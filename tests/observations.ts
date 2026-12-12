import type { Browser } from '@e2e-dev/web';
import { expect } from 'e2e';
import type { Result, Snapshot } from '../shared/shop.ts';

type Reply = { state: Snapshot; market: Snapshot; session: Snapshot; agent: Result; confirm: Result; cancel: Result; reset: Snapshot };

// Observe the real response belonging to a UI action, without intercepting or rewriting traffic.
export async function observe<K extends keyof Reply>(
  browser: Browser, endpoint: K, act: () => Promise<void>,
): Promise<Reply[K]> {
  const [response] = await Promise.all([
    browser.waitForResponse(r => new URL(r.url).pathname === '/api/' + endpoint),
    act(),
  ]);
  expect(response.status, 'HTTP /api/' + endpoint).toBe(200);
  return response.json<Reply[K]>();
}

export async function readAfterReload(browser: Browser) {
  return observe(browser, 'state', () => browser.reload());
}
