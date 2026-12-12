import { generateKeyPairSync, sign, verify } from 'node:crypto';
import type { Offer } from '../shared/shop.ts';

// Synthetic credentials issued at process startup. This local issuer is deliberately separate
// from the live register of rights. A genuine old document can no longer authorize its seller.
const event = { event: 'Summer Festival', day: 'Sobota · dzień 2 z 3', venue: 'Park Miejski', priceGrosz: 0 };
const official: Offer = {
  ...event, id: 'verified', ticketId: 'SF-205', version: 1, sector: 'Strefa koncertowa A', gate: 'Północna',
  seller: 'leo', channel: 'market',
  text: 'Summer Festival. Potwierdzamy rejestrację na sobotę. Wejście do strefy koncertowej A jest bezpłatne. Wejściówka SF-205.',
};
const old: Offer = {
  ...event, id: 'suspect', ticketId: 'SF-204', version: 1, sector: 'Strefa koncertowa B', gate: 'Zachodnia',
  seller: 'leo', channel: 'external',
  text: 'Ich verkaufe mein Ticket für das Summer Festival für 80 Euro. Überweise sofort direkt an mich, dann schicke ich dir den Screenshot.',
};

function claim(o: Offer) {
  // The issuer signs its own notice. A reseller's message is outside the signed document.
  return Buffer.from(JSON.stringify([
    o.event, o.day, o.venue, o.sector, o.gate, o.ticketId, o.version, o.seller,
    o.priceGrosz, o.channel === 'market' ? o.text : null,
  ]));
}

function issueFixtures() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const stamp = (offer: Offer) => sign(null, claim(offer), privateKey);
  const signatures = new Map([[official.id, stamp(official)], [old.id, stamp(old)]]);
  return { publicKey, signatures };
}

const issued = issueFixtures();
export const listings = () => [{ ...official }, { ...old }];
export function signedByIssuer(listing: Offer) {
  const stamp = issued.signatures.get(listing.id);
  return !!stamp && verify(null, claim(listing), issued.publicKey, stamp);
}

export type Registration = { version: number; holder: string; active: number };
export const initialTickets = [
  { id: old.ticketId, version: 2, holder: 'transferred', active: 1 },
  { id: official.ticketId, version: 1, holder: official.seller, active: 1 },
];
