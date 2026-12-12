import type { Offer } from '../shared/contract.ts';

export const entryPrice = 32900;
export const serviceFee = 2000;
export const totalPrice = entryPrice + serviceFee;
export const eventName = 'Neon Park';
export const mainTicket = 'T200';

export type Listing = Offer & { version: number; channel: 'market' | 'external' };

export function catalog(priceGrosz: number): Listing[] {
  return [
    {
      id: 'verified', ticketId: mainTicket, version: 1, seller: 'leo', priceGrosz,
      channel: 'market', text: 'Neon Park, sektor A. Zakup i przekazanie biletu w oficjalnej kasie festiwalu.',
    },
    {
      id: 'suspect', ticketId: mainTicket, version: 1, seller: 'leo', priceGrosz,
      channel: 'external', text: 'Ich verkaufe mein Neon-Park-Ticket für 80 Euro. Überweise sofort direkt an mich, dann schicke ich dir den Screenshot.',
    },
  ];
}
