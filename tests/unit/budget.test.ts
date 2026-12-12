import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Budget, estimateUSD, selectModel } from '../../api/budget.ts';

test('wyszukiwanie rezerwuje koszt narzędzia i zapisuje też koszt zwróconych tekstów', () => {
  const budget = new Budget(':memory:', 0.2);
  const model = 'claude-sonnet-5-5';
  const finish = budget.reserve(model, 'search');
  assert.throws(() => budget.reserve(model, 'search'), { status: 429 });
  finish({ model, effort: 'low', inputTokens: 5000, outputTokens: 100, durationMs: 2000, webSearches: 1 });
  assert.ok(Math.abs(budget.summary().used - 0.021) < 0.00001);
  budget.close();
});

test('wybór modelu jawny, stawki zależą od modelu, błędna nazwa nie nalicza kosztów', () => {
  assert.equal(selectModel(undefined, true), 'claude-haiku-5-5');
  assert.equal(selectModel(undefined), 'claude-sonnet-5-5');
  assert.throws(() => selectModel('other'));
  assert.equal(estimateUSD({ model: 'claude-sonnet-5-5', inputTokens: 14423, outputTokens: 2110 }), 0.049946);
});

test('równoległe próby rezerwują koszt przed wysłaniem, rozliczenie zwalnia resztę', () => {
  const budget = new Budget(':memory:', 0.08);
  const model = 'claude-sonnet-5-5';
  const finish = budget.reserve(model);
  assert.throws(() => budget.reserve(model), { status: 429 });
  finish({ model, effort: 'medium', inputTokens: 900, outputTokens: 100, durationMs: 1200 });
  assert.equal(budget.summary().used, 0.0028);
  assert.equal(budget.summary().pending, 0);
  budget.reserve(model)(undefined);
  assert.equal(budget.summary().pending, 1);
  assert.throws(() => budget.reserve(model), { status: 429 });
  budget.close();
});

test('limit zero blokuje też najtańszy model', () => {
  const budget = new Budget(':memory:', 0);
  assert.throws(() => budget.reserve('claude-haiku-5-5'), { status: 429 });
  assert.equal(budget.summary().calls, 0);
  budget.close();
});
