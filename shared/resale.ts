import type { Check } from './contract.ts';

// This issuer is local. External links can never be converted into these listings.
export type EventKind = 'festival' | 'concert' | 'sport' | 'theatre';
export type ResaleListing = {
  id: string; event: string; kind: EventKind; city: string; venue: string; day: string;
  ticketId: string; sector: string; seller: string; version: number; priceGrosz: number;
};
export type ResalePass = Omit<ResaleListing, 'id' | 'seller'> & {
  owner: 'max' | 'ola'; orderId: string; issuedAt: string;
};
type Terms = Pick<ResaleListing, 'id' | 'version' | 'priceGrosz'>;
export type ResaleAction =
  | { kind: 'list' }
  | ({ kind: 'verify' | 'prepare' } & Terms)
  | ({ kind: 'confirm'; proposalId: string; confirmed: true } & Terms)
  | { kind: 'cancel'; proposalId: string };

export type ResaleResult = { simulated: true; user: 'max' | 'ola' } & (
  | { stage: 'list'; listings: ResaleListing[]; passes: ResalePass[] }
  | { stage: 'blocked' | 'verified'; listing: ResaleListing; checks: Check[]; summary: string }
  | { stage: 'consent'; listing: ResaleListing; checks: Check[]; proposalId: string; expiresAt: string }
  | { stage: 'purchased'; pass: ResalePass; checks: Check[] }
  | { stage: 'cancelled' }
);
