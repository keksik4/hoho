import type { GiftInterest, Inspiration, Intent, Transfer } from '../shared/shop.ts';
import { categoryIds, type Category } from './market.ts';
import type { Assessment } from './claude.ts';
import type { Registry, Session } from './repository.ts';
import { listings } from './tickets.ts';

type Explicit = Exclude<Intent, { kind: 'assist' }>;
export type SearchIntent = {
  kind: 'search'; category: Category; terms: string[]; limitGrosz?: number; maxDeliveryDays?: number;
};
type Route = Explicit | { kind: 'question'; message: string } | SearchIntent;

export function grosz(text: string): number | undefined {
  const grouped = /^(\d{1,3})[ \u00a0\u202f](\d{3})(?=[.,]\d{1,2}$|$)/;
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text.trim().replace(grouped, '$1$2'));
  if (!match) return;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents > 0 && cents <= 10_000_000 ? cents : undefined;
}

function question(message: string): Route { return { kind: 'question', message }; }

// An order number or a foreign price is not the user's PLN spending limit.
function mentionsAmount(input: string, value: number | undefined) {
  if (!value) return false;
  const amounts = /(?<![\p{L}\d.,+\-])(?:\d{1,3}[ \u00a0\u202f]\d{3}|\d+)(?:[.,]\d+)?(?![.,]\d|\d)/gu;
  for (const match of input.matchAll(amounts)) {
    if (grosz(match[0]) !== value) continue;
    const before = input.slice(0, match.index);
    const after = input.slice(match.index + match[0].length);
    if (/(?:[$€£]|eur(?:o)?|usd|gbp)\s*$/iu.test(before)) continue;
    if (/^\s*(?:[$€£]|eur(?:o)?|usd|gbp|dni|days?|tage?)(?!\p{L})/iu.test(after)) continue;
    if (!/^\s*(?:zł(?:ot\p{L}*)?|pln)(?!\p{L})/iu.test(after) &&
        !/(?:^|\s)(?:do|za|maks(?:ymalnie)?\.?|limit|budżet|under|below|up to|for)\s*[:=]?\s*$/iu.test(before)) continue;
    return true;
  }
  return false;
}

const recipientNames = {
  ola: /(?<![\p{L}\d])ol(?:a|i|ę|ą|u)(?![\p{L}\d])/iu,
  max: /(?<![\p{L}\d])ma(?:x|ks)(?:a|owi|em|ie)?(?![\p{L}\d])/iu,
};

// Only infer a broad interest from an explicit gift request. A named model follows the usual search.
export function interestsIn(message: string, model: Assessment): Inspiration | undefined {
  const limitGrosz = grosz(model.amountPLN ?? '');
  if (model.action !== 'buy' || model.productId !== 'unknown' || model.recommendation !== 'proceed' ||
      model.concerns.length || !limitGrosz || !mentionsAmount(message, limitGrosz) ||
      !/(prezent|upominek|pod choink|święta|gwiazdk|podarun)/iu.test(message)) return;
  const topics: Record<GiftInterest, RegExp> = {
    music: /muzy|słucha|koncert/iu, reading: /książ|czyta|lektur/iu, travel: /podróż|wędrów|wyciecz/iu,
    sport: /sport|trening|biegani|fitness/iu, gaming: /gracz|\bgrać|\bgry\b|plansz|gier|gaming/iu,
    home: /domow|do domu|gotowa|przytul/iu, tech: /technik|technolog|gadżet|elektroni/iu, pets: /\bpsa\b|pies|psów|psiak/iu,
  };
  const interests = (Object.keys(topics) as GiftInterest[]).filter(key => topics[key].test(message)).slice(0, 4);
  if (interests.length) return { interests, limitGrosz };
  if (/nie (?:mam pomysłu|wiem co)|zaproponuj coś|jakiś prezent|pomysł na prezent/iu.test(message)) {
    return { interests: ['home', 'gaming', 'music', 'reading'], limitGrosz };
  }
  return undefined;
}

// Only the server can bind a proposal to a catalog entry or to a card the current user owns.
export function routeFreeText(registry: Registry, actor: Session, input: string, model: Assessment): Route {
  if (model.action === 'verify') {
    const references = new Set(input.toUpperCase().match(/(?<![\p{L}\d-])SF-\d+(?![\p{L}\d-])/gu));
    const match = references.size === 1 ? listings().filter(offer => references.has(offer.ticketId)) : [];
    return { kind: 'verify', offerId: match.length === 1 ? match[0]!.id : 'unknown', text: input };
  }
  if (model.recommendation !== 'proceed' || model.concerns.length) {
    return question('Wybierz jedną czynność. Obcą wiadomość wklej w sekcji weryfikacji.');
  }
  const amount = grosz(model.amountPLN ?? '');
  // The parsed ceiling must be visible in the user's own request.
  const explicitAmount = mentionsAmount(input, amount);
  if (model.action === 'buy') {
    const category = categoryIds.find(id => id === model.productId);
    if (!category) return question('Podaj nazwę produktu albo kliknij plus i wybierz, dla kogo szukasz prezentu.');
    if ((model.amountPLN && !explicitAmount) || (!amount && /\d\s*(?:zł|pln)/iu.test(input)) ||
        /(?:\d\s*(?:eur(?:o)?|usd|gbp|[€$£])|[€$£]\s*\d)/iu.test(input)) {
      return question('Podaj limit w złotych, np. „Słuchawki do 400 zł”.');
    }
    const days = model.deliveryDays ?? 0;
    if (!Number.isInteger(days) || days < 0 || days > 30) return question('Podaj termin dostawy od 1 do 30 dni.');
    return {
      kind: 'search', category, terms: model.terms ?? [],
      ...(amount && explicitAmount ? { limitGrosz: amount } : {}), ...(days ? { maxDeliveryDays: days } : {}),
    };
  }
  if (model.action === 'transfer') {
    const who = model.recipient;
    if (!who || who === 'unknown' || who === actor.user || !recipientNames[who].test(input)) {
      return question('Podaj imię drugiej osoby. W demonstracji możesz wybrać konto Max lub Ola.');
    }
    const owned = registry.snapshot(actor).wallet.items.filter(item => item.kind === 'gift');
    const ids = new Set(input.toUpperCase().match(/(?<![\p{L}\d])G\d+(?![\p{L}\d])/gu));
    const match = owned.filter(item => ids.size === 1
      ? ids.has(item.id) && (!amount || (explicitAmount && item.valueGrosz === amount))
      : ids.size === 0 && explicitAmount && item.valueGrosz === amount);
    if (match.length !== 1) return question('Podaj numer lub wartość jednej karty z portfela i imię odbiorcy.');
    return { kind: 'transfer', itemId: match[0]!.id, recipient: who } satisfies Transfer;
  }
  return question('Napisz, jaki produkt chcesz kupić, jaką kartę przekazać lub jaką ofertę sprawdzić.');
}
