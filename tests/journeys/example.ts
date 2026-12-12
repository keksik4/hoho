import type { Browser } from '@e2e-dev/web';
import { expect, type App, type Screen } from 'e2e';
import { observe } from '../observations.ts';

// Each e2e test opens its own browser session. No shared purchases, gifts or approvals.
export async function openExample(app: App, browser: Browser, screen: Screen, index: 1 | 2 | 3) {
  const start = await observe(browser, 'state', () => app.open('/'));
  await screen.getByTestId('balance').waitFor();
  await screen.getByRole('button', 'Pomiń').click();
  expect(start.wallet.user).toBe('max');
  expect(start.wallet.balanceGrosz).toBe(60_000);
  expect(start.events).toHaveLength(0);
  await expect(screen.getByTestId('balance')).toHaveText('600 zł');
  await screen.getByRole('button', 'Przykłady').click();
  await screen.getByRole('button', 'Przykład ' + index).click();
  return start;
}

// Match the consent to the proposal shown to the user. Nothing is replayed or stubbed.
export async function confirm(browser: Browser, screen: Screen, button: string, proposalId: string) {
  const [request, result] = await Promise.all([
    browser.waitForRequest({ method: 'POST', url: '**/api/confirm' }),
    observe(browser, 'confirm', () => screen.getByRole('button', button).click()),
  ]);
  expect(JSON.parse(request.postData ?? '{}')).toEqual({ proposalId });
  expect(result.decision).toBe('allow');
  expect(result.evidence.writes).toBeGreaterThan(0);
  return result;
}
