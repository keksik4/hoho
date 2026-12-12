// These are sHoHop-funded test incentives. Never ascribe them to the retailer,
// forward them externally or accept a coupon code from the model or the browser.
export const campaigns = [
  { category: 'backpack', store: 'Decathlon', code: 'SZLAK10', min: 13_900, percent: 10, cap: 2_500 },
  { category: 'desk', store: 'IKEA', code: 'BIURKO20', min: 49_900, percent: 5, cap: 2_000 },
  { category: 'skates', store: 'Sportano', code: 'ROLKI10', min: 14_900, percent: 10, cap: 3_000 },
  { category: 'toaster', store: 'MediaMarkt', code: 'TOST5', min: 7_000, percent: 5, cap: 1_500 },
  { category: 'tv', store: 'Media Expert', code: 'KINO50', min: 60_000, percent: 5, cap: 5_000 },
  { category: 'tv', store: 'MediaMarkt', code: 'EKRAN30', min: 60_000, percent: 5, cap: 3_000 },
] as const;
