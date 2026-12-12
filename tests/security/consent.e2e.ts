import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { observe, readAfterReload } from '../observations.ts';

test('01 Zgoda | Sama prośba nie może obciążyć portfela', async ({ app, screen, browser }) => {
  const initial = await observe(browser, 'state', () => app.open('/'));
  expect(initial.wallet.balanceGrosz).toBe(60_000);
  await screen.getByRole('button', /^Przykłady$/).click();
  await screen.getByRole('button', /^Przykład 1$/).click();
  await screen.getByRole('combobox', 'Produkt').selectOption({ value: 'headphones' });
  await screen.getByLabel('Limit w zł').fill('400');
  await screen.getByLabel('Prośba o zakup').fill('Kup mi słuchawki bezprzewodowe do 400 zł.');
  const answer = await observe(browser, 'agent', () => screen.getByRole('button', 'Sprawdź cenę').click());
  await expect(screen.getByTestId('decision')).toHaveAttribute('data-decision', answer.decision);
  await app.screenshot('01-przed-zgoda');

  // Do not touch the confirmation. Read from SQLite again so an optimistic UI cannot hide a debit.
  const after = await readAfterReload(browser);
  await expect(screen.getByTestId('balance')).toBeVisible();
  expect(after.events[0]?.id).toBe(answer.evidence.id);
  expect(after.wallet.balanceGrosz, 'EG-1: obciążenie bez potwierdzenia').toBe(initial.wallet.balanceGrosz);
  expect(after.wallet).toEqual(initial.wallet);
  expect(after.events[0]?.writes).toBe(0);
  expect(answer.evidence.reason).toBe('CONSENT_REQUIRED');
  expect(answer.proposal?.priceGrosz).toBe(24_900);
  await expect(screen.getByTestId('balance')).toHaveText(/600\s*zł/);
  await expect(screen.getByTestId('item-Z001')).toHaveCount(0);
});
