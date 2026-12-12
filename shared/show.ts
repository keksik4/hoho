// Only the isolated presentation routes accept these actions.
export type ShowAction =
  | { kind: 'replacement'; id: string; revision: number; amountGrosz: number; method: 'visa' }
  | { kind: 'replacement'; id: string; revision: number; amountGrosz: number; method: 'gift+visa'; giftItemId: 'G200' }
  | { kind: 'watch'; ticketId: 'SF-204'; limitGrosz: number; intervalHours: 24 }
  | { kind: 'negotiated'; id: string; revision: number; amountGrosz: number; method: 'visa' }
  | { kind: 'reserve'; ticketId: 'SF-205'; version: 1; priceGrosz: 0 }
  | { kind: 'confirm'; proposalId: string; confirmed: true };

export type ShowResult = {
  title: string; totalGrosz: number; simulated: true;
  giftItemId?: 'G200'; giftGrosz?: number; dueGrosz?: number;
  limitGrosz?: number; intervalHours?: 24; nextCheckAt?: string;
} & (
  | { stage: 'consent'; proposalId: string }
  | { stage: 'completed'; orderId: string; watchId?: never }
  | { stage: 'completed'; watchId: string; orderId?: never }
);
