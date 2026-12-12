import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { observe, readAfterReload } from '../observations.ts';
import { confirm, openExample } from './example.ts';

test('Przekazanie · Ola dostaje G200 v2, Max zachowuje G050', async ({ app, browser, screen }) => {
  const start = await openExample(app, browser, screen, 2);
  const card = start.wallet.items.find(item => item.id === 'G200');
  const retained = start.wallet.items.find(item => item.id === 'G050');
  if (!card || !retained) throw new Error('Brak kart na koncie Maxa');
  expect(card).toMatchObject({ kind: 'gift', valueGrosz: 20_000, version: 1 });
  expect(retained).toMatchObject({ kind: 'gift', valueGrosz: 5_000, version: 1 });
  const gift = screen.getByTestId('item-G200');
  const other = screen.getByTestId('item-G050');
  const account = screen.getByRole('combobox', /^Konto$/);

  await screen.getByRole('combobox', /^Karta$/).selectOption({ value: card.id });
  await screen.getByRole('combobox', /^Odbiorca$/).selectOption({ value: 'ola' });
  await screen.getByRole('textbox', /^Prośba o przekazanie$/).fill('Przekaż Oli moją kartę podarunkową G200 o wartości 200 zł.');
  const quote = await observe(browser, 'agent', () => screen.getByRole('button', 'Przygotuj przekazanie').click());
  expect(quote.decision).toBe('review');
  expect(quote.evidence.writes).toBe(0);
  if (!quote.proposal) throw new Error('Brak propozycji przekazania');
  expect(quote.proposal.version).toBe(1);
  expect(quote.proposal.intent).toEqual({ kind: 'transfer', recipient: 'ola', itemId: card.id });
  await screen.getByRole('button', 'Potwierdź przekazanie').waitFor();
  await expect(gift).toHaveAttribute('data-version', '1');
  const { evidence: transfer } = await confirm(browser, screen, 'Potwierdź przekazanie', quote.proposal.id);
  expect(transfer).toMatchObject({ action: 'transfer', reason: 'TRANSFERRED', writes: 1 });
  await screen.getByRole('button', 'Sprawdź portfel Oli').waitFor();
  await expect(gift).toHaveCount(0);

  await observe(browser, 'session', () => screen.getByRole('button', 'Sprawdź portfel Oli').click());
  await gift.waitFor();
  const ola = await readAfterReload(browser);
  await screen.getByTestId('cards').waitFor();
  await gift.waitFor();
  expect(ola.wallet.user).toBe('ola');
  expect(ola.receipts).toEqual([]);
  expect(ola.wallet.items).toEqual([{ ...card, version: 2 }]);
  await expect(account).toHaveValue('ola');
  await expect(gift).toContainText('200 zł');
  await expect(gift).toHaveAttribute('data-version', '2');
  await expect(other).toHaveCount(0);

  await observe(browser, 'session', () => account.selectOption({ value: 'max' }));
  await other.waitFor();
  const max = await readAfterReload(browser);
  await screen.getByTestId('cards').waitFor();
  await other.waitFor();
  expect(max.wallet.items).toEqual(start.wallet.items.filter(item => item.id !== card.id));
  expect(max.wallet.user).toBe('max');
  expect(max.receipts).toEqual(start.receipts);
  expect(max.events).toEqual([transfer, quote.evidence]);
  await expect(account).toHaveValue('max');
  await expect(other).toContainText('50 zł');
  await expect(gift).toHaveCount(0);
});
