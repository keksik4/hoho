import { giftExamples } from '../shared/wallet.ts';

// Local guard for common disclosures in either side of a conversation. A seller's
// public description is still untrusted. Do not log, return or persist matched text.
const secrets = /\b(?:sk-(?:ant-|proj-)?[\w-]{15,}|gh[pousr]_[a-z0-9]{20,}|(?:\d[ -]?){12,18}\d)\b|[\w.%+-]+@[\w.-]+\.[a-z]{2,}|(?:hasło|haslo|password|pin|kod sms|token) *[:=] *\S+/iu;
const codes = /\b(?:pin *[:=]? *\d{4,8}|(?:kod sms|kod blik|blik) *[:=]? *\d{3} ?\d{3})\b/iu;
const identity = /\bpesel *[:=-]? *(?:\d[ -]?){10}\d\b|(?<![\p{L}\d])\d{11}(?![\p{L}\d])/iu;
const street = /\b(?:(?:ulica|ul|aleja|plac|osiedle) |(?:ul|al|pl|os)\. *|adres *[:=] *)(?:[\p{L}\d.'’-]+ ){1,5}\d{1,5}[a-z]?\b/iu;
const postal = /\b(?:kod pocztowy|adres) *[:=]? *\d{2}-\d{3}\b/iu;
const locality = /(?:^|[,;:] *)\d{2}-\d{3} \p{Lu}\p{Ll}{2,}/u;

// Keep prices, budgets and part numbers distinct from Polish phone numbers.
const labelledPhone = /(?:\+48|0048|\btel(?:efon)?\.?|\bkontakt) *[:=-]? *(?:[(). -]{0,3}\d){9}(?!\d)/iu;
const phone = /(?<![\p{L}\d])(?:\d{3}[ .-]?\d{3}[ .-]?\d{3}|(?:\d{3}[ .-]\d{2}|\(?\d{2}\)?[ .-]\d{3})[ .-]\d{2}[ .-]\d{2})(?![\p{L}\d])/gu;
function hasPhone(text: string) {
  if (labelledPhone.test(text)) return true;
  for (const match of text.matchAll(phone)) {
    // Product codes such as Logitech's use a 3-6 split. An explicit phone
    // label or dialling prefix above takes precedence over that ambiguity.
    if (/^\d{3}-\d{6}$/.test(match[0])) continue;
    const prefix = text.slice(0, match.index);
    if (/^\d{9}$/.test(match[0]) && (/\b(?:model|sku|kod produktu) *[:=]? *$/iu.test(prefix) ||
        /\b[A-Z]{1,4}-$/.test(prefix))) continue;
    return true;
  }
  return false;
}

export function containsPrivateData(input: string): boolean {
  const text = input.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\s+/gu, ' ');
  const upper = text.toUpperCase();
  return secrets.test(text) || codes.test(text) || identity.test(text) ||
    street.test(text) || postal.test(text) || locality.test(text) || hasPhone(text) ||
    giftExamples.some(gift => upper.includes(gift.code));
}
