import type { Model } from './budget.ts';
import { ClientError } from './contracts.ts';
import type { Registry, Session } from './repository.ts';
import type { Shop } from './service.ts';

// The optional browser key is accepted only by a local server with no configured key.
// Validate access to the selected model without sending a prompt or following redirects.
export async function verifyModel(key: string, model: Model, transport: typeof fetch = fetch) {
  try {
    const response = await transport('https://api.anthropic.com/v1/models/' + encodeURIComponent(model), {
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      redirect: 'error', signal: AbortSignal.timeout(8000), cache: 'no-store',
    });
    if (response.status === 401 || response.status === 403 || response.status === 404) {
      await response.body?.cancel();
      return false;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error();
    }
    const modelInfo: unknown = await response.json();
    return !!modelInfo && typeof modelInfo === 'object' && 'id' in modelInfo && modelInfo.id === model;
  } catch {
    // Never propagate provider errors or echo the submitted value.
    throw new ClientError(503, 'Nie udało się połączyć z Claude. Spróbuj ponownie lub wybierz demo.');
  }
}

type Entry = {
  shop: Shop;
  show?: ReturnType<Shop['forPresentation']>;
  expiry: NodeJS.Timeout;
  until: number;
};

export class BrowserConnections {
  readonly #sessions = new Map<string, Entry>();
  readonly #pending = new Map<string, symbol>();
  readonly #verify: (key: string) => Promise<boolean>;
  readonly #create: (key: string) => Shop;
  readonly #lifetime: number;
  #verifying = 0;

  constructor(verify: (key: string) => Promise<boolean>, create: (key: string) => Shop, lifetime = 60 * 60 * 1000) {
    this.#verify = verify;
    this.#create = create;
    this.#lifetime = lifetime;
  }

  async connect(actor: Session, key: string) {
    if (this.#verifying + this.#sessions.size >= 16) throw new ClientError(429, 'Spróbuj ponownie za chwilę.');
    this.#verifying++;
    const id = actor.digest;
    const attempt = Symbol();
    this.#pending.set(id, attempt);
    try {
      if (!await this.#verify(key)) throw new ClientError(422, 'Sprawdź klucz i dostęp do modelu Claude.');
      if (this.#pending.get(id) !== attempt) throw new ClientError(409, 'Sesja się zmieniła. Odśwież stronę.');
      const shop = this.#create(key);
      this.disconnect(actor);
      const expiry = setTimeout(() => this.#sessions.delete(id), this.#lifetime).unref();
      this.#sessions.set(id, { shop, expiry, until: Date.now() + this.#lifetime });
    } finally {
      this.#verifying--;
      if (this.#pending.get(id) === attempt) this.#pending.delete(id);
    }
  }

  get(actor: Session | undefined, showRegistry?: Registry) {
    if (!actor) return;
    const entry = this.#sessions.get(actor.digest);
    if (!entry) return;
    if (entry.until <= Date.now()) {
      this.disconnect(actor);
      return;
    }
    if (!showRegistry) return entry.shop;
    return entry.show ??= entry.shop.forPresentation(showRegistry);
  }

  disconnect(actor: Session) {
    this.#pending.delete(actor.digest);
    clearTimeout(this.#sessions.get(actor.digest)?.expiry);
    this.#sessions.delete(actor.digest);
  }

  close() {
    this.#pending.clear();
    for (const entry of this.#sessions.values()) clearTimeout(entry.expiry);
    this.#sessions.clear();
  }
}
