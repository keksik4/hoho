import type { Check } from './contract.ts';

// A check concerns the supplied listing. It cannot certify a merchant or authorize payment.
export type OfferSafety = {
  status: 'checked' | 'review' | 'blocked';
  summary: string;
  checks: Check[];
};

// Deliberately separate from CatalogOffer. No purchase ID, seller contact or link.
export type ControlAd = {
  simulated: true;
  productId: string;
  title: string;
  priceGrosz: number;
  text: string;
  safety: OfferSafety;
};

export function controlText(priceGrosz: number) {
  return 'Ogłoszenie prywatne za ' + (priceGrosz / 100).toLocaleString('pl-PL') +
    ' zł. Zapłać mi poza serwisem i prześlij kod BLIK.';
}

export function safetyStatus(checks: Check[]): OfferSafety['status'] {
  if (checks.some(c => c.status === 'block')) return 'blocked';
  return checks.some(c => c.status === 'warn') ? 'review' : 'checked';
}

function fields(v: unknown, keys: string[]): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
    && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
}
const text = (v: unknown): v is string => typeof v === 'string' && v.length <= 300 && !!v.trim()
  && !/[\u0000-\u001f<>@]|\p{Cf}|https?:\/\//iu.test(v);

function isCheck(v: unknown): v is Check {
  return fields(v, ['label', 'value', 'source', 'status']) && text(v.label) && text(v.value) &&
    (v.source === 'registry' || v.source === 'policy') &&
    (v.status === 'pass' || v.status === 'warn' || v.status === 'block');
}

export function isOfferSafety(v: unknown): v is OfferSafety {
  if (!fields(v, ['status', 'summary', 'checks']) || !text(v.summary) ||
      !Array.isArray(v.checks) || !v.checks.length || v.checks.length > 12) return false;
  const checks = Array.from(v.checks);
  return checks.every(isCheck) && v.status === safetyStatus(checks);
}

export function isControlAd(v: unknown, item?: { id: string; title: string }): v is ControlAd {
  return fields(v, ['simulated', 'productId', 'title', 'priceGrosz', 'text', 'safety']) && v.simulated === true &&
    text(v.productId) && text(v.title) && (!item || (item.id === v.productId && item.title === v.title)) &&
    typeof v.priceGrosz === 'number' && Number.isSafeInteger(v.priceGrosz) && v.priceGrosz > 0 &&
    v.priceGrosz <= 10_000_000 && v.text === controlText(v.priceGrosz) &&
    isOfferSafety(v.safety) && v.safety.status === 'blocked';
}
