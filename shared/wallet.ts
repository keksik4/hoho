// Only simulated money and public demo gift cards. No payment credentials.
export const topUpMethods = ['blik', 'visa', 'mastercard'] as const;
export type TopUpMethod = typeof topUpMethods[number];

export type WalletAction = {
  requestId: string;
  confirmed: true;
  user: 'max' | 'ola';
} & (
  | { kind: 'topup'; amountGrosz: number; method: TopUpMethod }
  | { kind: 'redeem'; code: string }
);

export type WalletEntry = {
  id: string;
  time: string;
  title: string;
  amountGrosz: number;
  balanceGrosz: number;
  simulated: true;
} & (
  | { kind: 'topup'; method: TopUpMethod }
  | { kind: 'redeem'; method: 'gift'; itemId: string }
);

export const giftExamples: { code: string; title: string; valueGrosz: number }[] = [
  { code: 'KINO-5M2V', title: 'Karta do kina', valueGrosz: 2_500 },
  { code: 'CZYTAJ-7K4P', title: 'Karta do księgarni', valueGrosz: 7_500 },
  { code: 'DZWIEK-4H8N', title: 'Karta muzyczna', valueGrosz: 10_000 },
  { code: 'SPORT-9B3R', title: 'Karta sportowa', valueGrosz: 15_000 },
];
