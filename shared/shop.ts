// Public v2 contract. Monetary amounts are integer PLN grosze. No database or provider objects.
export type { Dialogue, DialogueLine } from './contract.ts';
import type { Check, Decision, Evidence, Person } from './contract.ts';
import type { WalletEntry } from './wallet.ts';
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
  url?: string | undefined;
  checkedAt?: string | undefined;
  fulfilment?: 'pickup' | 'shipping' | undefined;
};

// Top-level figures describe the lowest delivered price before personal constraints.
export type Product = Deal & {
  id: string;
  title: string;
  deals: Deal[];
  /** Named reference product. Prices are public, fulfilment and checkout run locally. */
  referenceId?: string;
};

export type CatalogOffer = {
  store: string;
  url: string;
  priceGrosz: number;
  checkedAt: string;
  shippingGrosz?: number;
  imageUrl?: string;
  condition?: 'new' | 'used' | 'refurbished';
};
export type CatalogItem = {
  id: string;
  category: string;
  title: string;
  brand: string;
  features: string[];
  offers: CatalogOffer[];
};
export type CatalogSearch = {
  total: number;
  limitGrosz?: number;
  items: CatalogItem[];
  /** Sources actually considered in the local price index. */
  sources?: { store: string; count: number }[];
};

export type Receipt = {
  orderId: string;
  merchant: string;
  title: string;
  totalGrosz: number;
  balanceGrosz: number;
  paidAt: string;
  method: 'wallet' | 'blik' | 'card' | 'visa' | 'mastercard';
  simulated: true;
};

export type Offer = {
  id: string; ticketId: string; priceGrosz: number; seller: Person; text: string;
  channel: 'market' | 'external'; version: number;
  event: string; day: string; sector: string; gate: string; venue: string;
};
export type Snapshot = {
  wallet: Wallet; products: Product[]; offers: Offer[]; events: Evidence[];
  approvedOfferIds?: string[];
  receipts?: Receipt[];
  walletHistory?: WalletEntry[];
  catalogStats?: { products: number; offers: number; stores: number };
  catalogStores?: string[];
};

export type Purchase = { kind: 'buy'; productId: string; limitGrosz: number; maxDeliveryDays?: number | undefined };
export type Transfer = { kind: 'transfer'; itemId: string; recipient: Person };
export type Intent = Purchase | Transfer
  | { kind: 'verify'; offerId: string; text: string }
  | { kind: 'assist'; includeUsed?: boolean | undefined; stores?: string[] | undefined };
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
  catalog?: CatalogSearch;
  receipt?: Receipt;
  offer?: Offer;
  highlights?: { start: number; end: number; label: string }[];
};
