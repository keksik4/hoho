// Only the isolated presentation routes accept these actions.
export type ShowAction =
  | { kind: 'replacement'; id: string; revision: number; amountGrosz: number; method: 'visa' }
  | { kind: 'negotiated'; id: string; revision: number; amountGrosz: number; method: 'visa' }
  | { kind: 'reserve'; ticketId: 'SF-205'; version: 1; priceGrosz: 0 }
  | { kind: 'confirm'; proposalId: string; confirmed: true };

export type ShowResult = { title: string; totalGrosz: number; simulated: true } & (
  | { stage: 'consent'; proposalId: string }
  | { stage: 'completed'; orderId: string }
);
