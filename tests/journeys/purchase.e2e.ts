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

function checkPrices(headphones: Product, stores: string[]) {
  expect(headphones.title).toBe('Sony WH-CH720N niebieskie');
  expect(new Set(headphones.deals.map(d => d.merchant)).size).toBeGreaterThan(1);
  expect(new Set(headphones.deals.map(d => d.url)).size).toBe(headphones.deals.length);
  // Recalculate the total for every offer independently of the server's ranking.
  const cost = (deal: Deal) => deal.baseGrosz + deal.shippingGrosz;
  for (const deal of headphones.deals) {
    expect(stores).toContain(deal.merchant);
    if (!deal.url || !deal.checkedAt) throw new Error('Brak źródła lub daty oferty ' + deal.dealId);
    const url = new URL(deal.url);
    expect(url.protocol).toBe('https:');
    expect(url.username + url.password).toBe('');
    expect(Number.isFinite(Date.parse(deal.checkedAt))).toBe(true);
    expect(['pickup', 'shipping']).toContain(deal.fulfilment);
    if (deal.fulfilment === 'pickup') expect(deal.shippingGrosz).toBe(0);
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

test('Zakup · Max zatwierdza Sony WH-CH720N za 249 zł przy limicie 400 zł', async ({ app, browser, screen }) => {
  const start = await openExample(app, browser, screen, 1);
  const headphones = start.products.find(product => product.id === 'headphones');
  if (!headphones || !start.catalogStores) throw new Error('Brak słuchawek lub sklepów w katalogu');
  const cheapest = checkPrices(headphones, start.catalogStores);
  const price = cheapest.totalGrosz;
  const remaining = start.wallet.balanceGrosz - price;
  expect(start.receipts).toEqual([]);
  expect(start.wallet.items.filter(item => item.kind === 'order')).toHaveLength(0);
  const balance = screen.getByTestId('balance');
  const order = screen.getByTestId('item-Z001');
  const decision = screen.getByTestId('decision');

  const message = 'Znajdź niebieskie słuchawki Sony WH-CH720N z ANC do 400 zł';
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
  for (const deal of headphones.deals) {
    await expect(decision).toContainText(deal.merchant);
    await expect(decision).toContainText(money(deal.totalGrosz));
  }
  await expect(balance).toHaveText('600 zł');
  await expect(order).toHaveCount(0);

  const [committed, purchase] = await Promise.all([
    nextState(browser),
    confirm(browser, screen, 'Potwierdź zakup', quote.proposal.id),
  ]);
  expect(purchase.evidence).toMatchObject({ action: 'buy', decision: 'allow', reason: 'PURCHASED', writes: 3 });
  expect(purchase.evidence.id).not.toBe(quote.evidence.id);
  expect(purchase.product).toEqual(headphones);
  await expect(decision).toHaveAttribute('data-reason', 'PURCHASED');
  await order.waitFor();
  await expect(balance).toHaveText(money(remaining));
  const receipt = purchase.receipt;
  if (!receipt) throw new Error('Brak potwierdzenia płatności za Z001');
  expect(receipt).toMatchObject({
    orderId: 'Z001', title: headphones.title, merchant: cheapest.merchant,
    method: 'wallet', simulated: true, totalGrosz: price, balanceGrosz: remaining,
  });
  expect(Number.isFinite(Date.parse(receipt.paidAt))).toBe(true);
  expect(committed.receipts).toEqual([receipt]);
  await expect(screen.getByTestId('receipt')).toContainText('Z001');
  const fresh = await readAfterReload(browser);
  await order.waitFor();

  expect(fresh.wallet).toEqual(committed.wallet);
  expect(fresh.receipts).toEqual(committed.receipts);
  expect(fresh.events).toEqual(committed.events);
  expect(fresh.wallet.user).toBe('max');
  expect(fresh.wallet.balanceGrosz).toBe(remaining);
  expect(fresh.wallet.items.filter(item => item.kind === 'gift')).toEqual(start.wallet.items);
  const orders = fresh.wallet.items.filter(item => item.kind === 'order');
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({ id: 'Z001', valueGrosz: price, version: 1 });
  expect(fresh.events).toEqual([purchase.evidence, quote.evidence]);
  await expect(balance).toHaveText(money(remaining));
  await order.click();
  const details = screen.getByRole('dialog', 'Zamówienie Z001');
  await expect(details).toContainText(headphones.title);
  await expect(details).toContainText(cheapest.merchant);
  await expect(details).toContainText(money(price));
  await expect(details.getByTestId('receipt')).toContainText('Portfel');
});
