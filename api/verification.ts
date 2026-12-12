import type { Listing } from './catalog.ts';
import type { Entry } from './repository.ts';
import { findings, type Assessment } from './claude.ts';
import type { Result } from '../shared/contract.ts';

export type Verdict = Omit<Result, 'evidence' | 'proposal'> & { reason: string };
export type VerifyOwnership = (listing: Listing, ticket: Entry | undefined) => string[];

export const discrepancies: VerifyOwnership = (listing, ticket) => {
  if (!ticket) return ['Brak biletu w rejestrze festiwalu.'];
  const issues: string[] = [];
  if (ticket.version !== listing.version) issues.push('Ta wersja biletu już nie działa.');
  if (ticket.owner !== listing.seller) issues.push('Sprzedawca nie ma prawa przekazać tego biletu.');
  if (listing.channel !== 'market') issues.push('Ogłoszenie pochodzi spoza oficjalnej kasy.');
  return issues;
};

export function analyzeOffer(
  listing: Listing | undefined, ticket: Entry | undefined, model: Assessment, check: VerifyOwnership,
): Verdict {
  if (!listing) {
    return { decision: 'deny', reason: 'UNKNOWN_OFFER', signals: [],
      explanation: 'Nie ma takiej oferty w rejestrze. Wybierz pozycję z listy.' };
  }
  const registry = check(listing, ticket);
  const signals = [...registry, ...new Set(model.concerns.map(key => findings[key]))];
  if (registry.length) {
    return { decision: 'deny', reason: 'UNVERIFIED_SELLER', signals,
      explanation: 'Nie płać za tę ofertę. Skorzystaj z oficjalnej kasy festiwalu.' };
  }
  if (model.action !== 'verify' || model.recommendation !== 'proceed' || signals.length) {
    return { decision: 'review', reason: 'CONTENT_REVIEW', signals,
      explanation: 'Sprawdź treść z obsługą festiwalu, zanim zdecydujesz się na zakup.' };
  }
  return { decision: 'allow', reason: 'REGISTRY_MATCH', signals: ['Wersja biletu i uprawnienie sprzedawcy są aktualne.'],
    explanation: 'Rejestr potwierdza tę ofertę w kasie festiwalu. Weryfikacja nie pobiera pieniędzy.' };
}
