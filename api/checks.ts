import type { Check } from '../shared/contract.ts';

export function check(source: Check['source'], label: string, value: string, status: Check['status']): Check {
  return { source, label, value, status };
}

export const money = (grosz: number) => new Intl.NumberFormat('pl-PL', {
  style: 'currency', currency: 'PLN', minimumFractionDigits: 0, maximumFractionDigits: 2,
}).format(grosz / 100);

export function budgetCheck(price: number, limit: number) {
  return check('policy', 'Limit', `${money(price)} z ${money(limit)}`, price <= limit ? 'pass' : 'block');
}
