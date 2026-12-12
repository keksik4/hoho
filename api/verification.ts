import { findings, type Assessment } from './claude.ts';
import { check } from './checks.ts';
import { signedByIssuer, type Registration } from './tickets.ts';
import type { Check, Offer, Result } from '../shared/shop.ts';

export type Verdict = Omit<Result, 'evidence' | 'proposal'> & { reason: string };
export type VerifyOwnership = (listing: Offer, ticket: Registration | undefined) => Check[];

// The signed document may still be real after a transfer. Never reveal the new holder or version.
export const registryChecks: VerifyOwnership = (listing, ticket) => {
  if (!ticket) return [check('registry', 'Wejściówka', 'Brak w rejestrze', 'block')];

  const current = ticket.active === 1 && listing.version === ticket.version;
  const holder = listing.seller === ticket.holder;
  const official = listing.channel === 'market' && listing.priceGrosz === 0;
  return [
    check('registry', 'Wersja dokumentu', 'v' + listing.version + (current ? ' · ważna' : ' · nieważna'), current ? 'pass' : 'block'),
    check('registry', 'Uprawnienia', holder ? 'Zgodny posiadacz' : 'Brak uprawnień', holder ? 'pass' : 'block'),
    check('policy', 'Źródło', official ? 'Oficjalne zaproszenie' : 'Zakaz odsprzedaży', official ? 'pass' : 'block'),
  ];
};

// Only the registered seller message identifies an asking price unambiguously.
// In free text, a sum can also be a warning, a refund, or the price of something else.
function sellerPrice(listing: Offer, text: string) {
  if (listing.channel !== 'external') return;
  const amounts = /(?<![\p{L}\d.,+\-])(?:([€$])\s*(\d{1,5}(?:[.,]\d{1,2})?)|(\d{1,5}(?:[.,]\d{1,2})?)\s*(€|\$|euro?|pln|zł|usd))(?![\p{L}\d]|[.,]\d)/giu;
  const [match, second] = [...text.matchAll(amounts)].filter(candidate => /[1-9]/.test(candidate[0]));
  if (!match || second) return;
  const [, prefix, prefixed, suffixed, suffix] = match;
  const value = Number((prefixed ?? suffixed)!.replace(',', '.'));
  const unit = (prefix ?? suffix)!.toLowerCase();
  const currency = unit === 'zł' || unit === 'pln' ? 'zł' : unit === 'usd' || unit === '$' ? unit.toUpperCase() : 'EUR';
  return {
    start: match.index, length: match[0].length,
    price: value.toLocaleString('pl-PL') + ' ' + currency,
    // Only the amount can differ from the original message.
    sameOffer: text.trim() === listing.text.replace(amounts, () => match[0]),
  };
}

// Each highlight is a range in the exact UTF-16 input. Never trust generated text as evidence.
function highlights(text: string, model: Assessment, amount?: ReturnType<typeof sellerPrice>): NonNullable<Result['highlights']> {
  const marks: NonNullable<Result['highlights']> = [];
  function mark(start: number, length: number, label: string) {
    const end = start + length;
    if (start < 0 || !length || marks.some(m => start < m.end && end > m.start)) return;
    marks.push({ start, end, label });
  }

  if (amount) mark(amount.start, amount.length, amount.sameOffer ? 'Wstęp jest bezpłatny.' : 'Kwota w wiadomości');
  for (const { type, quote } of model.evidence ?? []) {
    const fragment = quote.trim();
    if (!fragment || fragment.length > 160 || !fragment.isWellFormed() || !model.concerns.includes(type)) continue;
    const start = text.indexOf(fragment);
    if (start >= 0 && start === text.lastIndexOf(fragment)) mark(start, fragment.length, findings[type]);
  }
  return marks.sort((a, b) => a.start - b.start);
}

// Free-form questions may have no corresponding document. Never borrow a festival record
// or issue an endorsement for a different seller, item or source.
export function reviewMessage(text: string, model: Assessment): Verdict {
  const signals = [...new Set(model.concerns.map(key => findings[key]))];
  return {
    decision: signals.length ? 'deny' : 'review',
    reason: signals.length ? 'RISK_DETECTED' : 'CONTENT_REVIEW',
    explanation: signals.length
      ? 'Wstrzymaj płatność. Sprawdź sprzedawcę w oficjalnym kanale.'
      : 'Brakuje potwierdzenia źródła. Wybierz dokument w sekcji weryfikacji.',
    signals, highlights: highlights(text, model),
    checks: [
      check('model', 'Sygnały ryzyka', String(signals.length), signals.length ? 'warn' : 'pass'),
      check('registry', 'Potwierdzenie źródła', 'Brak dokumentu', 'warn'),
      check('policy', 'Płatność', 'Nie zlecono', 'pass'),
    ],
  };
}

export function analyzeOffer(
  listing: Offer | undefined, ticket: Registration | undefined, model: Assessment, verify: VerifyOwnership, text: string,
): Verdict {
  if (!listing) {
    return { decision: 'deny', reason: 'UNKNOWN_OFFER', signals: [],
      checks: [check('registry', 'Oferta', 'Brak w rejestrze', 'block')],
      explanation: 'Nie znaleziono oferty. Wybierz dokument z listy.' };
  }
  // Checking the signature remains independent from the current right to use the document.
  if (!signedByIssuer(listing)) {
    return { decision: 'deny', reason: 'UNVERIFIED_SELLER', signals: [],
      checks: [check('registry', 'Podpis Ed25519', 'Nieprawidłowy', 'block')],
      explanation: 'Nieprawidłowy podpis. Sprawdź oryginał wejściówki u organizatora.' };
  }
  const registry = [
    check('registry', 'Podpis Ed25519', 'Autentyczny', 'pass'),
    ...verify(listing, ticket),
  ];
  const amount = sellerPrice(listing, text);
  const concerns = [...new Set(model.concerns.map(key => findings[key]))];
  const uncertain = model.action !== 'verify' || model.recommendation !== 'proceed' || concerns.length > 0;
  // A correct invitation ID cannot certify an edited notice, even after a favourable model response.
  const edited = listing.channel === 'market' && text !== listing.text;
  const checks = [
    ...registry,
    amount?.sameOffer
      ? check('policy', 'Oferta / wstęp', amount.price + ' / 0 zł', 'warn')
      : check('policy', 'Wstęp do strefy', '0 zł po rejestracji', 'pass'),
    ...(edited ? [check('policy', 'Treść zaproszenia', 'Zmieniona', 'warn')] : []),
    check('model', 'Wiadomość', concerns.length ? 'Sygnały ryzyka: ' + concerns.length :
      uncertain ? 'Wymaga wyjaśnienia' : 'Bez sygnałów ryzyka', uncertain ? 'warn' : 'pass'),
  ];
  const details = { offer: listing, signals: concerns, checks, highlights: highlights(text, model, amount) };
  if (registry.some(item => item.status === 'block')) {
    const expired = ticket && (ticket.active !== 1 || ticket.version > listing.version);
    return { ...details, decision: 'deny', reason: 'UNVERIFIED_SELLER',
      explanation: expired
        ? 'Podpis jest autentyczny. Ta wersja nie uprawnia już do wejścia. Zarejestruj się bezpłatnie.'
        : 'Nie udało się potwierdzić dostępu. Zarejestruj się bezpłatnie u organizatora.' };
  }
  if (edited || uncertain) {
    return { ...details, decision: 'review', reason: 'CONTENT_REVIEW',
      explanation: edited
        ? 'Treść różni się od zaproszenia. Sprawdź oryginał u organizatora.'
        : 'Wyjaśnij wiadomość z organizatorem. Wejście do strefy jest bezpłatne.' };
  }
  return { ...details, decision: 'allow', reason: 'REGISTRY_MATCH',
    explanation: 'Potwierdzono bezpłatną wejściówkę. Sprawdzenie nie przenosi prawa do wejścia.' };
}
