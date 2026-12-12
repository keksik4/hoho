import type { Inspiration, Intent, Transfer } from '../shared/shop.ts';
import { readHobbies } from '../shared/giftTopics.ts';
import { categoryIds, type Category } from './market.ts';
import type { Assessment } from './claude.ts';
import type { Registry, Session } from './repository.ts';
import { listings } from './tickets.ts';
import { petInterests } from './search.ts';

type Explicit = Exclude<Intent, { kind: 'assist' }>;
export type SearchIntent = {
  kind: 'search'; category: Category; terms: string[]; limitGrosz?: number; maxDeliveryDays?: number;
};
type Route = Explicit | { kind: 'question'; message: string } | SearchIntent
  | { kind: 'browse'; terms: string[]; limitGrosz?: number };

export function grosz(text: string): number | undefined {
  const grouped = /^(\d{1,3})[ \u00a0\u202f](\d{3})(?=[.,]\d{1,2}$|$)/;
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text.trim().replace(grouped, '$1$2'));
  if (!match) return;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents > 0 && cents <= 10_000_000 ? cents : undefined;
}

function question(message: string): Extract<Route, { kind: 'question' }> { return { kind: 'question', message }; }

const foreign = /(?:\p{Sc}|eur(?:o)?|usd|gbp|chf|czk|uah|jpy|cny|nok|sek|rub|cad|aud|dkk|huf|dolar\p{L}*|funt\p{L}*|dollars?|pounds?)/u;
const foreignPrice = new RegExp('\\d\\s*' + foreign.source + '(?!\\p{L})|(?<!\\p{L})' + foreign.source + '\\s*\\d', 'iu');
const currency = /^\s*(?:z[łl](?:ot\p{L}*)?|pln)(?!\p{L})/iu;
const ceiling = /(?:^|\s)(?:do|za|max\.?|maks(?:ymalnie)?\.?|limit(?:em)?|bud[żz]et(?:em)?|under|below|up to|for)\s*[:=]?\s*$/iu;
const otherUnit = /^\p{L}|^\s*(?:dni|dzien|dzień|days?|tage?|os[oó]b\p{L}*|lat|szt\p{L}*|godzin\p{L}*|h|cm|mm|kg|g|gb|tb|cali)(?!\p{L})/iu;

// Model numbers, quantities and delivery windows cannot serve as spending limits.
// null means the stated amount is unsuitable; undefined means there was no amount.
function statedLimit(input: string): number | null | undefined {
  // Only test currencies next to amounts, so store names such as RTV EURO AGD are safe.
  if (foreignPrice.test(input)) return null;
  const amounts = /(?<![\p{L}\d.,+\-])[-+−]?(?:\d{1,3}[ \u00a0\u202f]\d{3}|\d+)(?:[.,]\d+)*(?![.,]\d|\d)/gu;
  let limit: number | undefined;
  for (const match of input.matchAll(amounts)) {
    const before = input.slice(0, match.index);
    const after = input.slice(match.index + match[0].length);
    if (!currency.test(after) && (!ceiling.test(before) || otherUnit.test(after))) continue;
    const amount = grosz(match[0]);
    if (amount === undefined || /[-+−]\s+$/.test(before) || (limit !== undefined && amount !== limit)) return null;
    limit = amount;
  }
  if (!limit && /\d\s*(?:z[łl](?:ot\p{L}*)?|pln)(?!\p{L})/iu.test(input)) return null;
  return limit;
}

const recipientNames = {
  ola: /(?<![\p{L}\d])ol(?:a|i|ę|ą|u)(?![\p{L}\d])/iu,
  max: /(?<![\p{L}\d])ma(?:x|ks)(?:a|owi|em|ie)?(?![\p{L}\d])/iu,
};

// Keep spoken PLN budgets on the read-only search path. A model-proposed
// amount alone can never become a user's payment or transfer instruction.
function searchBudget(input: string) {
  const thousands = new Map([
    ['jeden', 1], ['jednego', 1], ['dwa', 2], ['dwóch', 2], ['dwoch', 2],
    ['trzy', 3], ['trzech', 3], ['cztery', 4], ['czterech', 4], ['pięć', 5], ['pięciu', 5],
    ['sześć', 6], ['sześciu', 6], ['siedem', 7], ['siedmiu', 7], ['osiem', 8], ['ośmiu', 8],
    ['dziewięć', 9], ['dziewięciu', 9], ['dziesięć', 10], ['dziesięciu', 10],
  ]);
  const normalized = input.toLowerCase().replace(
    /(?<![\p{L}\d.,+-])(\p{L}+|\d+(?:[.,]\d{1,2})?)\s*(?:tysiąc(?:a|e|y)?|tysięcy|tysiecy|tysiac(?:a|e|y)?|tys\.?|k(?=\s*(?:zł|zl|pln)\b))(?!\p{L}|\d)/gu,
    (part, number: string) => {
      const units = thousands.get(number) ?? Number(number.replace(',', '.'));
      return Number.isFinite(units) ? String(Math.round(units * 1000)) : part;
    });
  return statedLimit(normalized);
}

// Never turn an excluded species into a gift recipient, even when the
// classifier latched on to the negative part of the sentence.
function requestedProduct(input: string, model: Assessment) {
  // An exact type is sufficient even if the classifier returns no catalog id.
  if (!model.productId || model.productId === 'unknown') {
    const word = input.trim().toLowerCase().replace(/\s+(?:do|under|up to)\s+\d+(?:[.,]\d{1,2})?\s*(?:zł|pln)?[.!?]?$/iu, '').replace(/[.!?]$/, '');
    if (/^(?:plecak|backpack)$/.test(word)) return 'backpack';
    if (/^(?:biurko|desk)$/.test(word)) return 'desk';
    if (/^(?:rolki|łyżworolki|inline skates|rollerblades)$/.test(word)) return 'skates';
    if (/^(?:toster|toaster)$/.test(word)) return 'toaster';
    if (/^(?:tv|telewizor(?:y)?|televisions?)$/.test(word)) return 'tv';
    if (/^(?:(?:najlepszy|najtańszy|best|cheapest) )?(?:telefon|smartfon|smartphone|phone)$/.test(word)) return 'phone';
  }
  if (model.productId === 'pets' && !petInterests(input).length && petInterests(input, true).length) return 'unknown';
  return model.productId;
}

// Only infer a broad interest from an explicit gift request. A named model follows the usual search.
export function interestsIn(message: string, model: Assessment): Inspiration | undefined {
  const limitGrosz = statedLimit(message);
  if (model.action !== 'buy' || requestedProduct(message, model) !== 'unknown' || model.recommendation !== 'proceed' ||
      model.concerns.length || !limitGrosz ||
      !/(prezent|upomin(?:ek|k)|pod choink|święta|gwiazdk|podarun)/iu.test(message)) return;
  const animals = petInterests(message);
  if (animals.length) return { interests: animals, limitGrosz };
  const { interests, focus } = readHobbies(message);
  if (interests.length) return { interests, limitGrosz, ...(focus.length ? { focus: [focus] } : {}) };
  if (/nie (?:mam pomysłu|wiem co)|zaproponuj coś|jakiś prezent|pomysł na prezent/iu.test(message)) {
    return { interests: ['home', 'gaming', 'music', 'reading'], limitGrosz };
  }
  return undefined;
}

// Read-only entry point also used by clients without a wallet.
export function routePurchase(input: string, model: Assessment, formLimit?: number):
  Extract<Route, { kind: 'search' | 'browse' | 'question' }> {
  if (model.action !== 'buy' || model.recommendation !== 'proceed' || model.concerns.length) {
    return question('Podaj nazwę produktu i opcjonalnie maksymalną kwotę.');
  }
  const amount = grosz(model.amountPLN ?? '');
  const stated = searchBudget(input);
  // A toy mouse for a cat is not a computer peripheral.
  const productId = requestedProduct(input, model);
  const animal = (productId === 'unknown' || productId === 'mouse') && petInterests(input).length;
  const category = animal ? 'pets' : categoryIds.find(id => id === productId);
  if (stated === null || (model.amountPLN && (!amount || (amount !== stated && amount !== formLimit)))) {
    return question('Podaj jeden limit w złotych, np. „do 400 zł”.');
  }
  const days = model.deliveryDays ?? 0;
  if (!Number.isInteger(days) || days < 0 || days > 30) return question('Podaj termin dostawy od 1 do 30 dni.');
  const limitGrosz = formLimit ? Math.min(formLimit, stated ?? formLimit) : stated;
  const constraints = { terms: model.terms ?? [], ...(limitGrosz ? { limitGrosz } : {}) };
  if (category) return { kind: 'search', category, ...constraints, ...(days ? { maxDeliveryDays: days } : {}) };
  if (productId === 'unknown' || (!productId && formLimit)) {
    if (days) return question('Poza katalogiem nie mogę potwierdzić terminu dostawy. Wybierz produkt z katalogu.');
    return { kind: 'browse', ...constraints };
  }
  return question('Podaj nazwę produktu albo wybierz, dla kogo szukasz prezentu.');
}

// Only the server can bind a proposal to a catalog entry or to a card the current user owns.
export function routeFreeText(
  registry: Registry, actor: Session, input: string, model: Assessment, formLimit?: number,
): Route {
  if (model.action === 'verify') {
    const references = new Set(input.toUpperCase().match(/(?<![\p{L}\d-])SF-\d+(?![\p{L}\d-])/gu));
    const match = references.size === 1 ? listings().filter(offer => references.has(offer.ticketId)) : [];
    return { kind: 'verify', offerId: match.length === 1 ? match[0]!.id : 'unknown', text: input };
  }
  if (model.recommendation !== 'proceed' || model.concerns.length) {
    return question('Wybierz jedną czynność. Obcą wiadomość wklej w sekcji weryfikacji.');
  }
  if (model.action === 'buy') return routePurchase(input, model, formLimit);
  if (model.action === 'transfer') {
    const amount = grosz(model.amountPLN ?? '');
    const stated = statedLimit(input);
    const who = model.recipient;
    if (!who || who === 'unknown' || who === actor.user || !recipientNames[who].test(input)) {
      return question('Podaj imię drugiej osoby. W demonstracji możesz wybrać konto Max lub Ola.');
    }
    const owned = registry.snapshot(actor).wallet.items.filter(item => item.kind === 'gift');
    const ids = new Set(input.toUpperCase().match(/(?<![\p{L}\d])G\d+(?![\p{L}\d])/gu));
    const explicitAmount = amount !== undefined && stated === amount;
    const match = owned.filter(item => ids.size === 1
      ? ids.has(item.id) && (!amount || (explicitAmount && item.valueGrosz === amount))
      : ids.size === 0 && explicitAmount && item.valueGrosz === amount);
    if (match.length !== 1) return question('Podaj numer lub wartość jednej karty z portfela i imię odbiorcy.');
    return { kind: 'transfer', itemId: match[0]!.id, recipient: who } satisfies Transfer;
  }
  return question('Napisz, jaki produkt chcesz kupić, jaką kartę przekazać lub jaką ofertę sprawdzić.');
}
