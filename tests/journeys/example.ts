import type { Browser } from '@e2e-dev/web';
import { expect, type App, type Screen } from 'e2e';
import { observe } from '../observations.ts';

// Each e2e test opens its own browser session. No shared purchases, gifts or approvals.
export async function openExample(app: App, browser: Browser, screen: Screen, index: 1 | 2 | 3) {
  const start = await observe(browser, 'state', () => app.open('/'));
  const cards = screen.getByTestId('cards');
  await cards.waitFor();
  await screen.getByRole('button', 'Pomiń').click();
  expect(start.wallet.user).toBe('max');
  expect(start.receipts).toEqual([]);
  expect(start.events).toHaveLength(0);
  await expect(cards).toContainText('Moje karty');
  await screen.getByRole('button', 'Przykłady').click();
  await screen.getByRole('button', 'Przykład ' + index).click();
  return start;
}

// Match the consent to the proposal shown to the user. Nothing is replayed or stubbed.
export async function confirm(
  browser: Browser, screen: Screen, button: string, proposalId: string,
  payment?: { method: 'blik'; review: () => Promise<void> },
) {
  let confirming = false;
  const [request, result] = await Promise.all([
    browser.waitForRequest(req => {
      if (req.method !== 'POST' || new URL(req.url).pathname !== '/api/confirm') return false;
      if (!confirming) throw new Error('Wysłano potwierdzenie przed świadomą zgodą użytkownika');
      return true;
    }),
    observe(browser, 'confirm', async () => {
      if (payment) await payment.review();
      confirming = true;
      await screen.getByRole('button', button).click();
    }),
  ]);
  const expected = payment ? { proposalId, method: payment.method } : { proposalId };
  expect(JSON.parse(request.postData ?? '{}')).toEqual(expected);
  expect(result.decision).toBe('allow');
  expect(result.evidence.writes).toBeGreaterThan(0);
  return result;
}
