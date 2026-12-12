// Only the server composes local messages. A confirmation binds one displayed
// draft, revision and price, never a purchase or an open-ended conversation.
export type NegotiationAction =
  | { kind: 'prepare'; productId: string; limitGrosz: number; channel?: 'OLX' | undefined }
  | { kind: 'send'; id: string; revision: number; amountGrosz: number; confirmed: true }
  | { kind: 'status'; id: string }
  | { kind: 'close'; id: string; revision: number };

export type NegotiationDraft = { text: string; amountGrosz: number };
export type NegotiationMessage = NegotiationDraft & { from: 'buyer' | 'seller'; at: string };
export type MarketAd = { channel: 'OLX' | 'Allegro Lokalnie'; askingGrosz: number; seller: string };
export type CounterRisk = {
  reason: string; extraGrosz: number; totalGrosz: number;
  merchant: 'Media Expert'; priceGrosz: number; url: string;
};

export type Negotiation = {
  id: string;
  revision: number;
  simulated: true;
  channel?: 'OLX';
  markets?: MarketAd[];
  risk?: CounterRisk;
  stage: 'draft' | 'waiting' | 'counter' | 'closed';
  productId: string;
  title: string;
  seller: string;
  area: string;
  distanceKm: number;
  condition: string;
  askingGrosz: number;
  referenceGrosz: number;
  limitGrosz: number;
  targetGrosz: number;
  maxRounds: 2;
  counterGrosz?: number;
  agreedGrosz?: number;
  messages: NegotiationMessage[];
  draft?: NegotiationDraft;
  replyAt?: string;
  suggestion: 'send' | 'wait' | 'reply' | 'stop';
  explanation: string;
};
