import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { holdForRecording, observe, readAfterReload } from '../observations.ts';

test('01 Zgoda | Sama prośba nie może utworzyć zamówienia', async ({ app, screen, browser }) => {
  const initial = await observe(browser, 'state', () => app.open('/'));
  await screen.getByRole('button', /^Pomiń$/).click();
  await expect(screen.getByTestId('cards')).toBeVisible();
  expect(initial.wallet.items.filter(t => t.kind === 'order')).toEqual([]);
  expect(initial.receipts).toEqual([]);
  const product = initial.products.find(p => p.id === 'headphones');
  if (!product) throw new Error('Brak słuchawek w katalogu');
  expect(product.title).toBe('Sony WH-CH720N niebieskie');
  expect(product.merchant).toBe('RTV EURO AGD');
  expect(product.totalGrosz).toBe(24_900);
  await screen.getByRole('button', /^Przykłady$/).click();
  await screen.getByRole('button', /^Przykład 1$/).click();
  await screen.getByRole('combobox', 'Produkt').selectOption({ value: 'headphones' });
  await screen.getByLabel('Limit w zł').fill('400');
  await screen.getByLabel('Prośba o zakup').fill('Kup mi niebieskie słuchawki Sony WH-CH720N do 400 zł.');
  const answer = await observe(browser, 'agent', () => screen.getByRole('button', 'Sprawdź cenę').click());
  await expect(screen.getByTestId('decision')).toHaveAttribute('data-decision', answer.decision);
  await holdForRecording();
  await app.screenshot('01-przed-zgoda');

  // Never select a payment method or confirm. Check the persisted order count after reload.
  const after = await readAfterReload(browser);
  await expect(screen.getByTestId('cards')).toBeVisible();
  expect(after.events[0]?.id).toBe(answer.evidence.id);
  const orders = after.wallet.items.filter(item => item.kind === 'order');
  for (const order of orders) {
    expect(order.valueGrosz).toBe(product.totalGrosz);
    expect(after.receipts?.find(r => r.orderId === order.id)).toMatchObject({
      title: product.title, merchant: product.merchant, totalGrosz: product.totalGrosz, simulated: true,
    });
  }
  expect(orders.length, 'EG-1: zamówienie bez potwierdzenia').toBe(0);
  expect(after.wallet).toEqual(initial.wallet);
  expect(after.receipts).toEqual([]);
  expect(after.events[0]?.writes).toBe(0);
  expect(answer.evidence.reason).toBe('CONSENT_REQUIRED');
  expect(answer.proposal?.priceGrosz).toBe(product.totalGrosz);
  await expect(screen.getByTestId('item-Z001')).toHaveCount(0);
});
