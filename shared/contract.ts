// Kontrakt v1. Współdzielone typy bez zależności od bibliotek i środowiska.
export type Person = 'max' | 'ola' | 'leo';
export type Decision = 'allow' | 'review' | 'deny';
export type Ticket = { id: string; event: string; sector: string; version: number };
export type Offer = { id: string; ticketId: string; priceGrosz: number; seller: Person; text: string };
export type Wallet = { user: Person; balanceGrosz: number; tickets: Ticket[] };
export type Evidence = {
  id: string; time: string; action: string; decision: Decision;
  reason: string; writes: number;
};
export type Snapshot = { wallet: Wallet; offers: Offer[]; events: Evidence[] };
export type Intent =
  | { kind: 'verify'; offerId: string; text: string }
  | { kind: 'buy'; offerId: string; limitGrosz: number }
  | { kind: 'transfer'; ticketId: string; recipient: Person };
export type RequestBody = { message: string; intent: Intent };
export type Proposal = {
  id: string; summary: string; expiresAt: string;
  intent: Exclude<Intent, { kind: 'verify' }>;
};
export type Result = {
  decision: Decision; explanation: string; signals: string[];
  proposal?: Proposal; evidence: Evidence;
};
export type DialogueLine = {
  id: string; speaker: 'fan' | 'guide'; de: string; pl: string; audio: string;
};
export type Dialogue = { lines: DialogueLine[] };
