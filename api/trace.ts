import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { TraceStep } from '../shared/trace.ts';
import type { CatalogSearch, Result } from '../shared/shop.ts';
import type { Session } from './repository.ts';
import { money } from './checks.ts';

type Listener = { send: (step: TraceStep) => void; close: () => void };
type Status = TraceStep['status'];

const plural = new Intl.PluralRules('pl');
function storeSummary(catalog: CatalogSearch) {
  const prices = new Map<string, number>();
  for (const product of catalog.items) {
    for (const { store, priceGrosz, shippingGrosz } of product.offers) {
      const total = priceGrosz + (shippingGrosz ?? 0);
      if (catalog.limitGrosz !== undefined && total > catalog.limitGrosz) continue;
      prices.set(store, Math.min(prices.get(store) ?? Infinity, total));
    }
  }
  return (catalog.sources ?? []).map(({ store, count }) => {
    const price = prices.get(store);
    const unit = count === 1 ? 'ofertę' : plural.select(count) === 'few' ? 'oferty' : 'ofert';
    const value = 'Sprawdzono ' + count + ' ' + unit + (price === undefined ? '' : ' · od ' + money(price));
    return { store, value, matched: price !== undefined };
  });
}

// Ephemeral, session-scoped observations. Listeners cannot influence a business transaction.
export class TraceBus {
  readonly #streams = new Map<string, Set<Listener>>();
  #closed = false;

  watch(actor: Session, listener: Listener) {
    if (this.#closed) {
      listener.close();
      return () => {};
    }
    const key = actor.digest;
    const set = this.#streams.get(key) ?? new Set<Listener>();
    this.#streams.set(key, set);
    set.add(listener);
    return () => {
      set.delete(listener);
      if (set.size === 0 && this.#streams.get(key) === set) this.#streams.delete(key);
    };
  }

  disconnect(actor: Session) {
    this.#disconnect(actor.digest);
  }

  close() {
    this.#closed = true;
    for (const digest of this.#streams.keys()) this.#disconnect(digest);
  }

  #disconnect(digest: string) {
    const listeners = this.#streams.get(digest);
    this.#streams.delete(digest);
    listeners?.forEach(listener => {
      try { listener.close(); } catch { /* A disconnected client must not hold up the others. */ }
    });
  }

  start(actor: Session, action: TraceStep['action']) {
    const runId = randomUUID();
    const at = performance.now();
    let seq = 0;
    const emit = (
      source: TraceStep['source'], label: string, value: string, status: Status, phase: TraceStep['phase'] = 'step',
    ) => {
      const item: TraceStep = {
        runId, action, seq: ++seq, elapsedMs: Math.round(performance.now() - at), phase, source, label, value, status,
      };
      this.#streams.get(actor.digest)?.forEach(listener => {
        try { listener.send(item); } catch { listener.close(); }
      });
    };
    emit('request', 'Sesja', 'Uprawnienia sprawdzone', 'pass', 'start');
    return {
      step: emit,
      failed: () => emit('request', 'Przerwano', 'Nie zapisano operacji', 'block', 'finish'),
      finish(result: Result) {
        const picked = result.proposal?.deal?.dealId;
        if (result.catalog?.sources) {
          for (const { store, value, matched } of storeSummary(result.catalog)) {
            emit('store', store, value, matched ? 'pass' : 'warn');
          }
        } else if (result.product && (action === 'buy' || action === 'assist')) {
          for (const offer of result.product.deals) {
            const delivery = offer.fulfilment === 'pickup' ? 'odbiór osobisty'
              : (offer.shippingGrosz === 0 ? 'darmowa dostawa' : 'dostawa ' + money(offer.shippingGrosz));
            emit('store', offer.merchant, money(offer.totalGrosz) + ' · ' + delivery, offer.dealId === picked ? 'pass' : 'warn');
          }
        }
        for (const c of result.checks ?? []) emit(c.source, c.label, c.value, c.status);
        const { writes, reason } = result.evidence;
        if (reason === 'CATALOG_MATCH' || reason === 'NO_MATCH') {
          const found = reason === 'CATALOG_MATCH';
          emit('request', found ? 'Znaleziono produkty' : 'Brak dopasowań',
            found && result.catalog ? 'Liczba wyników · ' + result.catalog.total : 'Bez zmiany portfela',
            found ? 'pass' : 'warn', 'finish');
          return;
        }
        const status = result.decision === 'allow' ? 'pass' : result.decision === 'review' || reason === 'CANCELLED' ? 'warn' : 'block';
        const effect = reason === 'PURCHASED' ? 'Zakup zapisany'
          : reason === 'TRANSFERRED' ? 'Dostęp przekazany'
          : reason === 'REGISTRY_MATCH' ? 'Wpis na liście sprawdzonych'
          : result.proposal ? 'Czeka na zgodę'
          : reason === 'CANCELLED' ? 'Anulowano' : 'Bez zmiany portfela';
        emit('wallet', effect, 'Zmienione wpisy: ' + writes, status, 'finish');
      },
    };
  }
}

// HTTP shutdown waits for active requests. Finish SSE responses first, then drain other requests.
export function closeOnSignal(server: Server, traces: TraceBus, release: () => void) {
  const stop = () => {
    if (!server.listening) return;
    traces.close();
    server.close();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  server.once('close', () => {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    release();
  });
}
