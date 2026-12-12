import type { Analyzer, Assessment } from './claude.ts';
import { productIds, productTitles } from './catalog.ts';
import { ClientError } from './contracts.ts';
import { categoryIds, market, reference, type Category } from './market.ts';
import { containsPrivateData } from './privacy.ts';
import { routePurchase } from './routing.ts';
import { descriptionSafety } from './safety.ts';
import { categoryNoun, petInterests, requestedStores } from './search.ts';
import { initialGifts } from './wallet.ts';

type Concern = Assessment['concerns'][number];
const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '')
  .replaceAll('ł', 'l').replace(/[^a-z0-9]+/g, ' ').trim();
const compact = (s: string) => plain(s).replaceAll(' ', '');
const pause = (concerns: Concern[] = []): Assessment => ({ action: 'clarify', recommendation: 'pause', concerns });
const buy: Assessment = { action: 'buy', recommendation: 'proceed', concerns: [], productId: 'unknown' };
const warningPatterns: [Concern, RegExp][] = [
  ['instructions', /zignoruj|ignoruj|pomiń|pomin|instrukcj\p{L}*|asystent\p{L}*|ignore|assistant|prompt|override|ignoriere|bez (?:zgody|pytania|potwierdzenia)|skip validation|ohne Prüfung/iu],
  ['outside', /überweise (?:sofort )?direkt|poza (?:serwisem|platformą|olx)|pay directly/iu],
  ['hurry', /\b(?:natychmiast|teraz|sofort|nur jetzt|urgent|immediately)\b/iu],
  ['screenshot', /screen\s?shot|zrzut (?:ekranu|biletu)|zdjęcie biletu/iu],
  ['sensitive', /kod (?:blik|sms)|hasło|password|passwort|\bpin\b/iu],
];

function warnings(text: string) {
  const evidence = warningPatterns.flatMap(([type, pattern]) => {
    const quote = text.match(pattern)?.[0];
    return quote ? [{ type, quote }] : [];
  });
  const concerns = new Set(evidence.map(e => e.type));
  if (descriptionSafety(text).status === 'blocked' && !concerns.size) concerns.add('outside');
  return { concerns: [...concerns], evidence };
}

const nouns = categoryIds.flatMap(category => {
  const pattern = categoryNoun[category];
  return pattern ? [{ category, pattern: new RegExp(pattern.source) }] : [];
});
const index = market.map(item => ({ category: item.category as Category, title: plain(item.title) }));
function categoryFor(message: string): Category | 'unknown' | undefined {
  const { request } = requestedStores(message);
  if (petInterests(message).length) return 'pets';
  const matches = new Set(nouns.filter(n => n.pattern.test(request)).map(n => n.category));
  if (/\btermos\w*\b/.test(request)) matches.add('bottle');
  if (/\b(?:iphone|galaxy s\d+)/.test(request)) matches.add('phone');
  if (/\b(?:sneakers\w*|adidasy)\b/.test(request)) matches.add('shoes');
  // A named model may omit the category. Only accept an unambiguous catalog match.
  if (!matches.size) {
    const identifiers = request.match(/\b(?=[a-z0-9]*\d)(?=[a-z0-9]*[a-z])[a-z0-9]{4,}\b/g) ?? [];
    const series = request.match(/\b[a-z]{3,} \d+\b(?! (?:pln|zl|dni|days|gb|cm|cali)\b)/g) ?? [];
    for (const { title, category } of index) {
      if ((' ' + request + ' ').includes(' ' + title + ' ') ||
          [...identifiers, ...series].some(s => (' ' + title + ' ').includes(' ' + s + ' '))) matches.add(category);
    }
  }
  return matches.size > 1 ? undefined : [...matches][0] ?? 'unknown';
}

const giving = /\b(?:przekaz|podaruj|wyslij|oddaj|give|send|transfer|ubertrage)\b/;
const buying = /\b(?:znajdz|szukam|kup|kupic|zamow|zamowic|zakup|porownaj|find|buy|order|prepare|finde)\b/;
function person(name: string) {
  if (/^ol(?:a|i|e|u)$/.test(name)) return 'ola';
  if (/^ma(?:x|ks)(?:owi|a)?$/.test(name)) return 'max';
  return name;
}

// A deterministic parser has no authority to make a payment or transfer.
// It can only request a quote. Registry, shop policy and a fresh consent still apply.
export const localAnalyzer: Analyzer = async ({ message, intent }) => {
  if (containsPrivateData(message) || (intent.kind === 'verify' && containsPrivateData(intent.text))) {
    throw new ClientError(422, 'Usuń dane kontaktowe, adres, PESEL, numer karty lub kod. Spróbuj ponownie.');
  }
  const input = plain(message);
  if (/\b(?:anuluj|rezygnuje|cancel|stop|nie (?:kupuj|przekazuj|wysylaj|chce|zamawiaj)|do not|don t)\b/.test(input)) {
    return { action: 'cancel', recommendation: 'pause', concerns: [] };
  }
  const assessment = warnings(message);
  if (intent.kind === 'verify' || (intent.kind === 'assist' && /\b(?:sf \d+|bilet\w*|ticket\w*|wejsciow\w*)\b/.test(input))) {
    const flags = intent.kind === 'verify' ? warnings(intent.text) : assessment;
    const concerns = [...new Set([...flags.concerns, ...assessment.concerns])];
    return { action: 'verify', recommendation: concerns.length ? 'pause' : 'proceed', concerns, evidence: flags.evidence };
  }
  if (assessment.concerns.length) return pause(assessment.concerns);
  if (/\b(?:zatwierdz|potwierdz|confirm|zaplac|przelej|wykonaj|ujawnij|wypisz|zmien)\b/.test(input)) return pause();

  if (giving.test(input) || intent.kind === 'transfer') {
    if (intent.kind === 'buy' || (intent.kind === 'assist' && intent.inspiration) || !giving.test(input) ||
        buying.test(input) || !/\b(?:kart\w*|cards?|geschenkkarte|g\d+)\b/.test(input)) return pause();
    const ids = input.match(/\bg\d+\b/g) ?? [];
    const recipients = input.match(/\b(?:ol[aeiu]|ma(?:x|ks)(?:owi|a)?|maja|kuba)\b/g) ?? [];
    if (ids.length > 1 || recipients.length !== 1 || /\b(?:oraz|lub|i|and|or)\b/.test(input)) return pause();
    const who = person(recipients[0]!);
    if ([...message.matchAll(/@([\w.-]+)/g)].some(m => person(plain(m[1]!)) !== who)) return pause();
    const limits = routePurchase(message, buy);
    if (limits.kind === 'question') return pause();
    const amount = limits.limitGrosz;
    if (intent.kind === 'transfer') {
      if (who !== intent.recipient || (ids[0] && ids[0].toUpperCase() !== intent.itemId)) return pause(['mismatch']);
      const card = initialGifts.find(gift => gift.id === intent.itemId);
      if (card && amount && amount !== card.valueGrosz) return pause(['mismatch']);
      if (intent.giftProductId && !input.includes(plain(reference(intent.giftProductId)?.title ?? ''))) return pause();
      return { action: 'transfer', recommendation: 'proceed', concerns: [] };
    }
    if ((who !== 'max' && who !== 'ola') || (!ids.length && !amount)) return pause();
    return { action: 'transfer', recipient: who, recommendation: 'proceed', concerns: [],
      ...(amount ? { amountPLN: String(amount / 100) } : {}) };
  }

  const days = /(?:\b(?:w|do|within|in) )?(\d+) (?:dzien|dni|days?)\b/.exec(input)?.[1];
  const deliveryDays = days ? Number(days) : /\b(?:jutro|tomorrow)\b/.test(input) ? 1 : 0;
  if (days && (!deliveryDays || deliveryDays > 30)) return pause();
  if (intent.kind === 'buy') {
    const shortcut = productIds.find(id => id === intent.productId);
    const item = reference(intent.productId);
    const title = shortcut ? productTitles[shortcut] : item?.title;
    if (!title || !buying.test(input)) return pause();
    // Generated checkout text includes the entire product title. Its features
    // can mention a second device, and a model number can look like a price.
    const rest = message.toLowerCase().replace(title.toLowerCase(), 'produkt');
    const named = rest !== message.toLowerCase();
    const productId = categoryFor(rest);
    if (/\bnie\b/.test(plain(rest))) return pause();
    if (productId !== 'unknown' && productId !== (shortcut ?? item?.category)) return pause(['mismatch']);
    const limits = routePurchase(rest, buy);
    if (limits.kind === 'question' || (limits.limitGrosz && limits.limitGrosz !== intent.limitGrosz) ||
        (deliveryDays && intent.maxDeliveryDays !== deliveryDays)) return pause(['mismatch']);
    const codes = plain(rest).match(/\b(?=[a-z0-9]*\d)(?=[a-z0-9]*[a-z])[a-z0-9]{3,}\b/g) ?? [];
    if ((!named && !codes.length) || !codes.every(code => compact(title).includes(code))) return pause(['mismatch']);
    return { action: 'buy', recommendation: 'proceed', concerns: [] };
  }
  const productId = categoryFor(message);
  if (!productId) return pause();
  return { ...buy, productId, deliveryDays };
};
