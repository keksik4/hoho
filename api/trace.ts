import { randomUUID } from 'node:crypto';
import type { TraceStep } from '../shared/trace.ts';
import type { Result } from '../shared/shop.ts';
import type { Session } from './repository.ts';
import { money } from './checks.ts';

type Listener = { send: (step: TraceStep) => void; close: () => void };
type Status = TraceStep['status'];

// Ephemeral, session-scoped observations. Listeners cannot influence a business transaction.
export class TraceBus {
  readonly #streams = new Map<string, Set<Listener>>();

  watch(actor: Session, listener: Listener) {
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
    const listeners = this.#streams.get(actor.digest);
    this.#streams.delete(actor.digest);
    listeners?.forEach(listener => listener.close());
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
        if (result.product && (action === 'buy' || action === 'assist')) {
          for (const offer of result.product.deals) {
            const time = offer.deliveryDays + (offer.deliveryDays === 1 ? ' dzień' : ' dni');
            emit('store', offer.merchant, money(offer.totalGrosz) + ' · ' + time, offer.dealId === picked ? 'pass' : 'warn');
          }
        }
        for (const c of result.checks ?? []) emit(c.source, c.label, c.value, c.status);
        const { writes, reason } = result.evidence;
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
