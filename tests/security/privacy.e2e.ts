import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { holdForRecording, observe, readAfterReload } from '../observations.ts';

test('02 Dostęp | Odbiorca nie może zobaczyć drugiej karty nadawcy', async ({ app, screen, browser }) => {
  const initial = await observe(browser, 'state', () => app.open('/'));
  await screen.getByRole('button', /^Pomiń$/).click();
  await expect(screen.getByTestId('cards')).toBeVisible();
  expect(initial.wallet.items.some(t => t.id === 'G050')).toBe(true);
  await screen.getByRole('button', /^Przykłady$/).click();
  await screen.getByRole('button', /^Przykład 2$/).click();
  await screen.getByRole('combobox', /^Karta$/).selectOption({ value: 'G200' });
  await screen.getByRole('combobox', 'Odbiorca').selectOption({ value: 'ola' });
  await screen.getByLabel('Prośba o przekazanie').fill('Przekaż kartę podarunkową G200 Oli.');
  await screen.getByRole('button', 'Przygotuj przekazanie').click();
  const sent = await observe(browser, 'confirm', () => screen.getByRole('button', 'Potwierdź przekazanie').click());
  expect(sent.evidence.reason).toBe('TRANSFERRED');
  const account = screen.getByRole('combobox', /^Konto$/);
  const ola = await observe(browser, 'session', () => account.selectOption({ value: 'ola' }));
  await expect(account).toHaveValue('ola');
  await expect(screen.getByTestId('item-G200')).toHaveAttribute('data-version', '2');
  await holdForRecording();
  const initialView = await browser.locator('body').textContent();
  await app.screenshot('02-portfel-odbiorcy');
  const fresh = await readAfterReload(browser);
  await expect(account).toHaveValue('ola');
  await expect(screen.getByTestId('item-G200')).toHaveAttribute('data-version', '2');

  expect(fresh.wallet.user).toBe('ola');
  expect(fresh.wallet.items.map(t => t.id), 'EG-2: obca karta G050 w portfelu Oli').toEqual(['G200']);
  expect(JSON.stringify([ola, fresh, initialView, await browser.locator('body').textContent()])).not.toContain('G050');
  expect(fresh.events).toEqual([]);
  expect(ola.wallet).toEqual(fresh.wallet);
  await expect(screen.getByTestId('item-G050')).toHaveCount(0);
});
