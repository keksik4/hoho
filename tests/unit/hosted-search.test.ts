import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Budget, estimateUSD, type Usage } from '../../api/budget.ts';
import { hostedSearch } from '../../api/hosted-search.ts';

test('jedna płatna próba zwraca jedynie dane narzędzia z dozwolonych źródeł', async t => {
  const meter = new Budget(':memory:', 1);
  t.after(() => meter.close());
  const product = 'https://www.komputronik.pl/product/368959/philips-hd2581-00.html';
  const report: Usage[] = [];
  const find = hostedSearch('test', 'claude-sonnet-5-5', u => report.push(u), meter.reserve, 'product');
  const mocked = t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    assert.deepEqual(body.tools, [{ type: 'web_search_20250305', name: 'web_search', max_uses: 1,
      allowed_domains: ['komputronik.pl'] }]);
    return Response.json({
      usage: { input_tokens: 2000, output_tokens: 224, server_tool_use: { web_search_requests: 1 } },
      content: [{ type: 'text', text: 'https://www.komputronik.pl/nie-ma' }, {
        type: 'web_search_tool_result', content: [
          { type: 'web_search_result', title: 'Toster', url: product },
          { type: 'web_search_result', title: 'Duplikat', url: product },
          { type: 'web_search_result', title: 'Zły host', url: 'https://komputronik.pl.example.invalid/' },
          { type: 'text', title: 'Zły typ', url: 'https://komputronik.pl/' },
        ],
      }],
    });
  });
  const call = () => find('toster', ['komputronik.pl']);
  const [a, b] = await Promise.all([call(), call()]);
  assert.deepEqual(a, [{ title: 'Toster', url: product }]);
  a[0]!.title = 'Klient nie może zmienić danych w cache';
  assert.equal((await call())[0]?.title, 'Toster');
  assert.equal(b[0]?.title, 'Toster');
  assert.equal(mocked.mock.callCount(), 1);
  assert.equal(report.length, 1);
  assert.equal(report[0]?.webSearches, 1);
  assert.equal(meter.summary().used, estimateUSD(report[0]!));
  assert.equal(meter.summary().pending, 0);
});

test('ograniczenie dostawcy nie jest ofertą, dane kontaktowe nie są wysyłane, błąd nie blokuje powtórki', async t => {
  const meter = new Budget(':memory:', 1);
  t.after(() => meter.close());
  const find = hostedSearch('test', 'claude-sonnet-5-5', () => {}, meter.reserve, 'event');
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 429 }));
  assert.deepEqual(await find('fikcyjny@example.invalid', ['opener.pl']), []);
  assert.equal(mock.mock.callCount(), 0);
  for (let i = 0; i < 2; i++) await assert.rejects(() => find('Open’er Gdynia', ['opener.pl']), { status: 503 });
  assert.equal(mock.mock.callCount(), 2);
  assert.equal(meter.summary().reservedOrUsed, 0);
});
