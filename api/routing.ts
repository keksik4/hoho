import type { Intent, Purchase, Transfer } from '../shared/shop.ts';
import { productIds } from './catalog.ts';
import type { Assessment } from './claude.ts';
import type { Registry, Session } from './repository.ts';
import { listings } from './tickets.ts';

type Explicit = Exclude<Intent, { kind: 'assist' }>;
type Route = Explicit | { kind: 'question'; message: string };

export function grosz(text: string): number | undefined {
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents > 0 && cents <= 10_000_000 ? cents : undefined;
}

function question(message: string): Route { return { kind: 'question', message }; }

// Only the server can bind a proposal to a catalog entry or to a card the current user owns.
export function routeFreeText(registry: Registry, actor: Session, input: string, model: Assessment): Route {
  if (model.action === 'verify') {
    const match = listings().filter(offer => input.toUpperCase().includes(offer.ticketId));
    return { kind: 'verify', offerId: match.length === 1 ? match[0]!.id : 'unknown', text: input };
  }
  if (model.recommendation !== 'proceed' || model.concerns.length) {
    return question('Wybierz jedną czynność. Obcą wiadomość wklej w sekcji weryfikacji.');
  }
  const amount = grosz(model.amountPLN ?? '');
  // The parsed ceiling must be visible in the user's own request.
  const explicitAmount = amount && [...input.matchAll(/\d+(?:[.,]\d+)?/g)].some(m => grosz(m[0]) === amount);
  if (model.action === 'buy') {
    const id = productIds.find(id => id === model.productId);
    if (!id) return question('Wybierz słuchawki, głośnik, czytnik, plecak albo lampkę i podaj limit w zł.');
    if (!amount || !explicitAmount) return question('Dodaj maksymalną kwotę z dostawą, np. „Słuchawki do 400 zł”.');
    const days = model.deliveryDays ?? 0;
    if (!Number.isInteger(days) || days < 0 || days > 30) return question('Podaj termin dostawy od 1 do 30 dni.');
    return { kind: 'buy', productId: id, limitGrosz: amount, ...(days ? { maxDeliveryDays: days } : {}) } satisfies Purchase;
  }
  if (model.action === 'transfer') {
    const who = model.recipient;
    if (!who || who === 'unknown' || who === actor.user) return question('Podaj odbiorcę innego niż właściciel karty.');
    const owned = registry.snapshot(actor).wallet.items.filter(item => item.kind === 'gift');
    const match = owned.filter(item => item.valueGrosz === amount);
    if (!explicitAmount || match.length !== 1) return question('Wskaż wartość karty w swoim portfelu i imię odbiorcy.');
    return { kind: 'transfer', itemId: match[0]!.id, recipient: who } satisfies Transfer;
  }
  return question('Napisz, jaki produkt chcesz kupić, jaką kartę przekazać lub jaką ofertę sprawdzić.');
}
