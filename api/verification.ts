import type { Listing } from './catalog.ts';
import type { Entry } from './repository.ts';
import { findings, type Assessment } from './claude.ts';
import { check } from './checks.ts';
import type { Check, Result } from '../shared/contract.ts';

export type Verdict = Omit<Result, 'evidence' | 'proposal'> & { reason: string };
export type VerifyOwnership = (listing: Listing, ticket: Entry | undefined) => Check[];

// Show the seller's eligibility, never the identity or version of the new owner's ticket.
export const registryChecks: VerifyOwnership = (listing, ticket) => {
  if (!ticket) return [check('registry', 'Bilet', 'Brak biletu w rejestrze', 'block')];
  const version = ticket.version === listing.version;
  const owner = ticket.owner === listing.seller;
  const official = listing.channel === 'market';
  return [
    check('registry', 'Wersja z oferty', `${listing.version} · ${version ? 'aktywna' : 'nieważna'}`, version ? 'pass' : 'block'),
    check('registry', 'Uprawnienia', owner ? 'Sprzedawca ma dostęp' : 'Sprzedawca nie ma dostępu', owner ? 'pass' : 'block'),
    check('policy', 'Kanał sprzedaży', official ? 'Oficjalna kasa' : 'Poza oficjalną kasą', official ? 'pass' : 'block'),
  ];
};

export function analyzeOffer(
  listing: Listing | undefined, ticket: Entry | undefined, model: Assessment, verify: VerifyOwnership,
): Verdict {
  if (!listing) {
    return { decision: 'deny', reason: 'UNKNOWN_OFFER', signals: [],
      checks: [check('registry', 'Oferta', 'Brak w rejestrze', 'block')],
      explanation: 'Nie ma takiej oferty w rejestrze. Wybierz pozycję z listy.' };
  }
  const registry = verify(listing, ticket);
  const blocks = registry.filter(item => item.status === 'block');
  const concerns = [...new Set(model.concerns.map(key => findings[key]))];
  const review = model.action !== 'verify' || model.recommendation !== 'proceed' || concerns.length > 0;
  const checks = [
    ...registry,
    check('model', 'Wiadomość', concerns.length ? `Sygnały ryzyka: ${concerns.length}` :
      review ? 'Wymaga wyjaśnienia' : 'Bez sygnałów ryzyka', review ? 'warn' : 'pass'),
  ];
  if (blocks.length) {
    const signals = [...blocks.map(item => item.label + ': ' + item.value), ...concerns];
    return { decision: 'deny', reason: 'UNVERIFIED_SELLER', signals, checks,
      explanation: 'Nie płać za tę ofertę. Skorzystaj z oficjalnej kasy festiwalu.' };
  }
  if (review) {
    return { decision: 'review', reason: 'CONTENT_REVIEW', signals: concerns, checks,
      explanation: 'Sprawdź treść z obsługą festiwalu, zanim zdecydujesz się na zakup.' };
  }
  return { decision: 'allow', reason: 'REGISTRY_MATCH', checks,
    signals: ['Wersja biletu i uprawnienie sprzedawcy są aktualne.'],
    explanation: 'Rejestr potwierdza tę ofertę w kasie festiwalu. Weryfikacja nie pobiera pieniędzy.' };
}
