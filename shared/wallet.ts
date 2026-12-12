// Public samples only. No payment credentials or account balances.
export type WalletAction = {
  requestId: string;
  confirmed: true;
  user: 'max' | 'ola';
  kind: 'redeem';
  code: string;
};

export type WalletEntry = {
  id: string;
  time: string;
  title: string;
  merchant: string;
  amountGrosz: number;
  simulated: true;
  kind: 'redeem';
  method: 'gift';
  itemId: string;
};

export const giftExamples: {
  code: string; title: string; merchant: string; description: string; valueGrosz: number;
}[] = [
  { code: 'TECH-5M2V', title: 'MediaMarkt', merchant: 'MediaMarkt', description: 'Elektronika i akcesoria', valueGrosz: 2_500 },
  { code: 'DOM-7K4P', title: 'IKEA', merchant: 'IKEA', description: 'Oświetlenie i wyposażenie domu', valueGrosz: 7_500 },
  { code: 'DZWIEK-4H8N', title: 'RTV EURO AGD', merchant: 'RTV EURO AGD', description: 'Sprzęt audio i AGD', valueGrosz: 10_000 },
  { code: 'SPORT-9B3R', title: 'Decathlon', merchant: 'Decathlon', description: 'Sprzęt sportowy i turystyka', valueGrosz: 15_000 },
];
