import { test, type Browser } from '@e2e-dev/web';
import { expect } from 'e2e';
import type { Deal, Product, Snapshot } from '../../shared/shop.ts';
import { observe, readAfterReload } from '../observations.ts';
import { confirm, openExample } from './example.ts';

const money = (grosz: number) => (grosz / 100).toLocaleString('pl-PL') + ' zł';

// Observe the app's own follow-up read. This adds neither an API call nor a reload.
async function nextState(browser: Browser) {
  const response = await browser.waitForResponse(r => new URL(r.url).pathname === '/api/state');
  expect(response.status, 'HTTP /api/state').toBe(200);
  return response.json<Snapshot>();
}

function sourceUrl(deal: Deal) {
  if (!deal.url) throw new Error('Brak źródła oferty ' + deal.dealId);
  return deal.url;
}

function checkPrices(headphones: Product, stores: string[]) {
  expect(headphones.title).toBe('Sony WH-CH720N niebieskie');
  expect(new Set(headphones.deals.map(d => d.merchant)).size).toBeGreaterThanOrEqual(4);
  expect(new Set(headphones.deals.map(d => d.url)).size).toBe(headphones.deals.length);
  // Recalculate the total for every offer independently of the server's ranking.
  const cost = (deal: Deal) => deal.baseGrosz + deal.shippingGrosz;
  for (const deal of headphones.deals) {
    expect(stores).toContain(deal.merchant);
    if (!deal.checkedAt) throw new Error('Brak daty oferty ' + deal.dealId);
    const url = new URL(sourceUrl(deal));
    expect(url.protocol).toBe('https:');
    expect(url.username + url.password).toBe('');
    expect(Number.isFinite(Date.parse(deal.checkedAt))).toBe(true);
    expect(['unknown', 'shipping']).toContain(deal.fulfilment);
    if (deal.fulfilment === 'unknown') expect(deal.shippingGrosz).toBe(0);
    expect(Number.isSafeInteger(deal.baseGrosz)).toBe(true);
    expect(deal.baseGrosz).toBeGreaterThan(0);
    expect(Number.isSafeInteger(deal.shippingGrosz)).toBe(true);
    expect(deal.shippingGrosz).toBeGreaterThanOrEqual(0);
    expect(deal.totalGrosz).toBe(cost(deal));
  }
  const cheapest = headphones.deals.toSorted((a, b) => cost(a) - cost(b))[0];
  if (!cheapest?.url) throw new Error('Brak najtańszej oferty słuchawek');
  expect(cheapest).toMatchObject({
    merchant: 'RTV EURO AGD', baseGrosz: 24_900, shippingGrosz: 0, totalGrosz: 24_900, fulfilment: 'shipping',
  });
  expect(new URL(cheapest.url).hostname).toBe('www.euro.com.pl');
  expect(headphones).toMatchObject(cheapest);
  return cheapest;
}

test('Zakup · Max wybiera BLIK i osobno zatwierdza Sony WH-CH720N za 249 zł', async ({ app, browser, screen }) => {
  const start = await openExample(app, browser, screen, 1);
  const headphones = start.products.find(product => product.id === 'headphones');
  if (!headphones || !start.catalogStores) throw new Error('Brak słuchawek lub sklepów w katalogu');
  const cheapest = checkPrices(headphones, start.catalogStores);
  const price = cheapest.totalGrosz;
  expect(start.wallet.items.filter(item => item.kind === 'order')).toHaveLength(0);
  const order = screen.getByTestId('item-Z001');
  const decision = screen.getByTestId('decision');
  const summary = decision.getByTestId('payment-summary');
  const receiptView = screen.getByTestId('receipt');
  const approve = screen.getByRole('button', 'Potwierdź zakup');

  const message = 'Szukam niebieskich słuchawek Sony WH-CH720N z ANC na prezent świąteczny do 400 zł';
  const intent = { kind: 'buy', productId: headphones.id, limitGrosz: 40_000 };
  await screen.getByRole('combobox', /^Produkt$/).selectOption({ value: headphones.id });
  await screen.getByLabel('Limit w zł').fill('400');
  await screen.getByRole('textbox', /^Prośba o zakup$/).fill(message);
  const [pending, request, quote] = await Promise.all([
    nextState(browser),
    browser.waitForRequest({ method: 'POST', url: '**/api/agent' }),
    observe(browser, 'agent', () => screen.getByRole('button', 'Sprawdź cenę').click()),
  ]);
  expect(JSON.parse(request.postData ?? '{}')).toEqual({ message, intent });
  expect(quote.decision).toBe('review');
  expect(quote.evidence).toMatchObject({ action: 'buy', reason: 'CONSENT_REQUIRED', decision: 'review', writes: 0 });
  expect(quote.product).toEqual(headphones);
  expect(quote.receipt).toBeUndefined();
  if (!quote.proposal) throw new Error('Brak propozycji zakupu');
  expect(quote.proposal.intent).toEqual(intent);
  expect(quote.proposal.priceGrosz).toBe(price);
  expect(quote.proposal.version).toBe(cheapest.version);
  expect(quote.proposal.deal).toEqual(cheapest);
  expect(pending.wallet).toEqual(start.wallet);
  expect(pending.receipts).toEqual(start.receipts);
  expect(pending.events).toEqual([quote.evidence]);
  await decision.waitFor();
  await expect(decision).toHaveAttribute('data-reason', 'CONSENT_REQUIRED');
  await expect(decision).toContainText(headphones.title);
  const comparison = decision.getByRole('group', 'Porównanie cen');
  const sources = comparison.getByRole('link');
  await expect(sources).toHaveCount(headphones.deals.length);
  for (const deal of headphones.deals) {
    const source = sources.filter({ hasText: deal.merchant });
    await expect(source).toBeVisible();
    await expect(source).toHaveAttribute('href', sourceUrl(deal));
    await expect(comparison).toContainText(money(deal.totalGrosz));
  }
  for (const method of ['BLIK', 'Visa', 'Mastercard']) {
    await expect(screen.getByRole('button', method)).toBeVisible();
  }
  await expect(summary).toHaveCount(0);
  await expect(approve).toHaveCount(0);
  await expect(decision.getByRole('slider')).toHaveCount(0);
  await expect(order).toHaveCount(0);
  await expect(receiptView).toHaveCount(0);

  const [committed, purchase] = await Promise.all([
    nextState(browser),
    confirm(browser, screen, 'Potwierdź zakup', quote.proposal.id, {
      method: 'blik',
      async review() {
        await screen.getByRole('button', 'BLIK').click();
        await expect(summary).toContainText('Płatność testowa');
        await expect(summary).toContainText('BLIK');
        await expect(summary).toContainText(cheapest.merchant);
        await expect(summary).toContainText(new RegExp('Do zapłaty\\s*' + money(price) + '\\s*$'));
        await expect(approve).toBeVisible();
        await expect(order).toHaveCount(0);
        await expect(receiptView).toHaveCount(0);
      },
    }),
  ]);
  expect(purchase.evidence).toMatchObject({ action: 'buy', decision: 'allow', reason: 'PURCHASED', writes: 1 });
  expect(purchase.evidence.id).not.toBe(quote.evidence.id);
  expect(purchase.product).toEqual(headphones);
  await expect(decision).toHaveAttribute('data-reason', 'PURCHASED');
  await order.waitFor();
  const receipt = purchase.receipt;
  if (!receipt) throw new Error('Brak potwierdzenia płatności za Z001');
  expect(receipt).toMatchObject({
    orderId: 'Z001', title: headphones.title, merchant: cheapest.merchant,
    method: 'blik', simulated: true, totalGrosz: price,
  });
  expect(Number.isFinite(Date.parse(receipt.paidAt))).toBe(true);
  expect(committed.receipts).toEqual([receipt]);
  await expect(receiptView).toContainText('Z001');
  await expect(receiptView).toContainText('BLIK');
  await expect(receiptView).toContainText(cheapest.merchant);
  await expect(receiptView).toContainText(money(price));
  const fresh = await readAfterReload(browser);
  await screen.getByTestId('cards').waitFor();
  await order.waitFor();

  expect(fresh.wallet).toEqual(committed.wallet);
  expect(fresh.receipts).toEqual(committed.receipts);
  expect(fresh.events).toEqual(committed.events);
  expect(fresh.wallet.user).toBe('max');
  expect(fresh.wallet.items.filter(item => item.kind === 'gift')).toEqual(start.wallet.items);
  const orders = fresh.wallet.items.filter(item => item.kind === 'order');
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({ id: 'Z001', valueGrosz: price, version: 1 });
  expect(fresh.events).toEqual([purchase.evidence, quote.evidence]);
  await order.click();
  const details = screen.getByRole('dialog', 'Zamówienie Z001');
  await expect(details).toContainText(headphones.title);
  await expect(details).toContainText(cheapest.merchant);
  await expect(details).toContainText(money(price));
  await expect(details.getByTestId('receipt')).toContainText('BLIK');
});
