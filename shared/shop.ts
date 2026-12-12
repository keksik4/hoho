// Public v2 contract. Monetary amounts are integer PLN grosze. No database or provider objects.
export type { Dialogue, DialogueLine } from './contract.ts';
import type { Check, Decision, Evidence, Person } from './contract.ts';
import type { WalletEntry } from './wallet.ts';
import type { ControlAd, OfferSafety } from './safety.ts';
export type { Check, Decision, Evidence, Person };

export type Item = {
  id: string;
  kind: 'gift' | 'order';
  title: string;
  valueGrosz: number;
  version: number;
  merchant?: string;
  giftPlan?: GiftPlan;
};
export type Wallet = { user: Exclude<Person, 'leo'>; items: Item[] };
export type Rating = {
  score: number; count: number;
  insights?: { sampleSize: number; pros: string[]; cons: string[] } | undefined;
};

export type Coupon = {
  code: string; originalGrosz: number; discountGrosz: number; simulated: true;
};
export type Deal = {
  coupon?: Coupon | undefined;
  safety?: OfferSafety;
  dealId: string;
  merchant: string;
  baseGrosz: number;
  shippingGrosz: number;
  totalGrosz: number;
  deliveryDays: number;
  version: number;
  url?: string | undefined;
  checkedAt?: string | undefined;
  /** With unknown shipping, the local simulation covers the item only. Pickup is a legacy value. */
  fulfilment?: 'unknown' | 'pickup' | 'shipping' | undefined;
  imageUrl?: string | undefined;
  rating?: Rating | undefined;
};

// Top-level figures describe the lowest simulated price before personal constraints.
export type Product = Deal & {
  id: string;
  title: string;
  deals: Deal[];
  /** Named reference product. Prices are public, fulfilment and checkout run locally. */
  referenceId?: string;
};

export type CatalogOffer = {
  coupon?: Coupon;
  safety?: OfferSafety;
  store: string;
  url: string;
  priceGrosz: number;
  checkedAt: string;
  shippingGrosz?: number;
  imageUrl?: string;
  rating?: Rating;
  condition?: 'new' | 'used' | 'refurbished';
};
export type CatalogItem = {
  controlAd?: ControlAd;
  id: string;
  category: string;
  title: string;
  brand: string;
  features: string[];
  offers: CatalogOffer[];
  suggestion?: { reason: string; gift?: GiftUse; personIndex?: number };
};
export const giftInterests = ['music', 'reading', 'travel', 'sport', 'gaming', 'home', 'tech', 'pets', 'cats'] as const;
export type GiftInterest = typeof giftInterests[number];
export type Inspiration = {
  interests: GiftInterest[]; limitGrosz: number; others?: GiftInterest[][] | undefined;
  mode?: 'product' | 'ideas' | undefined;
  ageGroup?: 'child' | 'teen' | 'adult' | 'senior' | undefined;
  gender?: 'female' | 'male' | 'other' | undefined;
  /** Per-person catalogue category IDs. Personal descriptions stay in the browser. */
  focus?: string[][] | undefined;
};
export type CatalogSearch = {
  ideas?: boolean;
  total: number;
  limitGrosz?: number;
  maxDeliveryDays?: number;
  items: CatalogItem[];
  /** Sources actually considered in the local price index. */
  sources?: { store: string; count: number }[];
};

export type GiftUse = {
  itemId: string;
  merchant: string;
  version: number;
  valueGrosz: number;
  appliedGrosz: number;
  remainingGrosz: number;
  dueGrosz: number;
};

export type GiftPlan = {
  productId: string;
  title: string;
  merchant: string;
  priceGrosz: number;
  shippingGrosz: number;
  dueTodayGrosz: number;
  giftDate: string;
  promotionDate: string;
  code: string;
  discountPercent: number;
  savingGrosz: number;
  futureGrosz: number;
  remainingGrosz: number;
  itemId: string;
  valueGrosz: number;
  recipient: 'ola';
  simulated: true;
  url: string;
  imageUrl?: string;
};

export type Receipt = {
  coupon?: Coupon;
  orderId: string;
  merchant: string;
  title: string;
  totalGrosz: number;
  paidAt: string;
  url?: string;
  method: 'blik' | 'visa' | 'mastercard' | 'gift';
  gift?: GiftUse;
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
export type Transfer = { kind: 'transfer'; itemId: string; recipient: Person; giftProductId?: string | undefined };
export type Intent = Purchase | Transfer
  | { kind: 'verify'; offerId: string; text: string }
  | { kind: 'assist'; includeUsed?: boolean | undefined; stores?: string[] | undefined;
      occasion?: 'christmas' | undefined; inspiration?: Inspiration | undefined };
export type RequestBody = { message: string; intent: Intent };

export type Proposal = {
  id: string;
  summary: string;
  expiresAt: string;
  intent: Purchase | Transfer;
  version: number;
  priceGrosz?: number;
  deal?: Deal;
  gift?: GiftUse;
};
/** A read-only merchant listing. It cannot be used as a proposal or a product identifier. */
export type Reference = {
  kind: 'reference'; title: string; store: string; url: string; checkedAt: string;
  priceGrosz?: number | undefined; imageUrl?: string | undefined;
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
  references?: Reference[];
  giftPlan?: GiftPlan;
  receipt?: Receipt;
  offer?: Offer;
  highlights?: { start: number; end: number; label: string }[];
};
