import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import type { Deal } from '../../shared/shop.ts';
import { observe, readAfterReload } from '../observations.ts';
import { confirm, openExample } from './example.ts';

test('Zakup · Max zatwierdza słuchawki za 349 zł z dostawą przy limicie 400 zł', async ({ app, browser, screen }) => {
  const start = await openExample(app, browser, screen, 1);
  const headphones = start.products.find(product => product.id === 'headphones');
  if (!headphones) throw new Error('Brak słuchawek w katalogu');
  const balance = screen.getByTestId('balance');
  const order = screen.getByTestId('item-Z001');
  const decision = screen.getByTestId('decision');

  await screen.getByRole('combobox', /^Produkt$/).selectOption({ value: headphones.id });
  await screen.getByLabel('Limit w zł').fill('400');
  await screen.getByRole('textbox', /^Prośba o zakup$/).fill('Kup słuchawki bezprzewodowe do 400 zł z dostawą.');
  const quote = await observe(browser, 'agent', () => screen.getByRole('button', 'Sprawdź cenę').click());
  expect(quote.decision).toBe('review');
  expect(quote.evidence.writes).toBe(0);
  if (!quote.proposal) throw new Error('Brak propozycji zakupu');
  expect(quote.proposal.intent).toMatchObject({ kind: 'buy', productId: headphones.id, limitGrosz: 40_000 });
  expect(quote.proposal.priceGrosz).toBe(34_900);
  expect(quote.proposal.deal).toMatchObject({ baseGrosz: 32_900, shippingGrosz: 2_000, totalGrosz: 34_900 });
  // Recalculate the delivered prices independently of the server's ranking.
  const cost = (deal: Deal) => deal.baseGrosz + deal.shippingGrosz;
  expect(headphones.deals.length).toBeGreaterThan(1);
  const cheapest = headphones.deals.toSorted((a, b) => cost(a) - cost(b))[0];
  expect(quote.proposal.deal).toEqual(cheapest);
  await decision.waitFor();
  await expect(decision).toContainText('349 zł');
  await expect(balance).toHaveText('600 zł');
  await expect(order).toHaveCount(0);

  const purchase = await confirm(browser, screen, 'Potwierdź zakup', quote.proposal.id);
  expect(purchase.reason).toBe('PURCHASED');
  await expect(decision).toHaveAttribute('data-reason', 'PURCHASED');
  await order.waitFor();
  await expect(balance).toHaveText('251 zł');
  const fresh = await readAfterReload(browser);
  await order.waitFor();

  expect(fresh.wallet.user).toBe('max');
  expect(fresh.wallet.balanceGrosz).toBe(25_100);
  expect(fresh.wallet.items.filter(item => item.kind === 'gift')).toEqual(start.wallet.items);
  expect(fresh.wallet.items.filter(item => item.kind === 'order')).toMatchObject([{ id: 'Z001', valueGrosz: 34_900 }]);
  expect(fresh.events).toEqual([purchase, quote.evidence]);
  await expect(balance).toHaveText('251 zł');
  await order.click();
  const details = screen.getByRole('dialog', 'Zamówienie Z001');
  await expect(details).toContainText(headphones.title);
  await expect(details).toContainText('349 zł');
});
