import type { Snapshot } from './shop.ts';
import type { WalletAction } from './wallet.ts';

/** Retry an ambiguous outcome only with the original idempotency key. */
export async function changeWallet(action: WalletAction): Promise<Snapshot> {
  const unknown = 'Nie udało się potwierdzić operacji. Sprawdź historię lub ponów tę samą próbę.';
  let response: Response;
  let result: unknown;
  try {
    response = await fetch('/api/wallet', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(action),
      signal: AbortSignal.timeout(10_000),
    });
    result = await response.json();
  } catch {
    throw new Error(unknown);
  }
  if (!result || typeof result !== 'object') throw new Error(unknown);
  if (!response.ok) {
    throw new Error('error' in result && typeof result.error === 'string' ? result.error : unknown);
  }
  const state = result as Partial<Snapshot>;
  if (state.wallet?.user !== action.user || !Number.isSafeInteger(state.wallet.balanceGrosz)
    || !Array.isArray(state.wallet.items) || !Array.isArray(state.walletHistory) || !Array.isArray(state.receipts)
    || !Array.isArray(state.products) || !Array.isArray(state.offers) || !Array.isArray(state.events)) {
    throw new Error(unknown);
  }
  return state as Snapshot;
}
