// Public v2 contract. Monetary amounts are integer PLN grosze. No database or provider objects.
export type { Dialogue, DialogueLine } from './contract.ts';
import type { Check, Decision, Evidence, Person } from './contract.ts';
export type { Check, Decision, Evidence, Person };

export type Item = {
  id: string;
  kind: 'gift' | 'order';
  title: string;
  valueGrosz: number;
  version: number;
};
export type Wallet = { user: Exclude<Person, 'leo'>; balanceGrosz: number; items: Item[] };

export type Deal = {
  dealId: string;
  merchant: string;
  baseGrosz: number;
  shippingGrosz: number;
  totalGrosz: number;
  deliveryDays: number;
  version: number;
};

// Top-level figures describe the lowest delivered price before personal constraints.
export type Product = Deal & {
  id: string;
  title: string;
  deals: Deal[];
};

export type Offer = {
  id: string; ticketId: string; priceGrosz: number; seller: Person; text: string;
  channel: 'market' | 'external'; version: number;
  event: string; day: string; sector: string; gate: string; venue: string;
};
export type Snapshot = {
  wallet: Wallet; products: Product[]; offers: Offer[]; events: Evidence[];
  approvedOfferIds?: string[];
};

export type Purchase = { kind: 'buy'; productId: string; limitGrosz: number; maxDeliveryDays?: number | undefined };
export type Transfer = { kind: 'transfer'; itemId: string; recipient: Person };
export type Intent = Purchase | Transfer
  | { kind: 'verify'; offerId: string; text: string }
  | { kind: 'assist' };
export type RequestBody = { message: string; intent: Intent };

export type Proposal = {
  id: string;
  summary: string;
  expiresAt: string;
  intent: Purchase | Transfer;
  version: number;
  priceGrosz?: number;
  deal?: Deal;
};
export type Result = {
  decision: Decision;
  explanation: string;
  signals: string[];
  evidence: Evidence;
  checks?: Check[];
  proposal?: Proposal;
  product?: Product;
  offer?: Offer;
  highlights?: { start: number; end: number; label: string }[];
};
