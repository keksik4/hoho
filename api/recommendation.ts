import type { CatalogOffer, Item } from '../shared/shop.ts';
import { check, money } from './checks.ts';
import { giftPlanFor, matchGift } from './gifts.ts';
import { shops, type PriceBook } from './market.ts';
import { assessItem } from './safety.ts';
import type { Match } from './search.ts';
import { simulatedTotal } from '../shared/shipping.ts';

const average = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function reviews(offers: CatalogOffer[]) {
  // Aggregates from separate sites can contain syndicated reviews. Never pool their denominators.
  const rated = offers.flatMap(offer => {
    const { rating, store } = offer;
    if (!rating) return [];
    const detail = rating.insights;
    const steps = [check('registry', 'Oceny · ' + store, average.format(rating.score) + '/5 · liczba ocen ' +
      rating.count.toLocaleString('pl-PL'), 'pass')];
    if (detail) {
      const summary = [detail.pros[0], detail.cons[0]].filter(Boolean).join(' ');
      steps.push(check('registry', 'Opinie · ' + store + ' (' + detail.sampleSize + ')', summary, 'pass'));
    }
    return steps;
  });
  return rated.length ? rated : [check('registry', 'Opinie', 'Brak zweryfikowanych ocen tego modelu', 'warn')];
}

// A price check is read-only. Only a separate, signed-in operation can spend or transfer a card.
export function enrichMatch(ranking: Match, book: PriceBook, items: Item[], christmas: boolean): Match {
  const catalog = ranking.catalog;
  if (!catalog?.items.length) return ranking;
  const now = new Date();
  const control = catalog.items.findIndex(p => p.category === 'shoes' ||
    (p.brand === 'JBL' && /^JBL Tune 730BT\b/i.test(p.title)));
  const assessed = catalog.items.map((item, i) => assessItem(item, shops, i === control, now, book));
  const match = { ...ranking, catalog: { ...catalog, items: assessed } };
  const product = assessed[0];
  const best = product?.offers[0];
  if (!product || !best) return match;
  const cards = items.filter(item => item.kind === 'gift');
  const limit = catalog.limitGrosz;
  const offers = product.offers.filter(o => !limit || simulatedTotal(o) <= limit);
  const checks = [...match.checks ?? [], check('registry', 'Wariant', product.title, 'pass'), ...reviews(offers),
    check('registry', best.store, best.shippingGrosz === undefined ? 'Dostawa do sprawdzenia' :
      best.shippingGrosz === 0 ? 'Darmowa dostawa' : 'Dostawa ' + money(best.shippingGrosz),
      best.shippingGrosz === undefined ? 'warn' : 'pass')];
  for (const card of cards) {
    const offer = offers.find(o => o.store === card.merchant);
    const gift = offer && matchGift([card], offer.store, simulatedTotal(offer));
    checks.push(check('registry', 'Karta ' + card.title, gift
      ? 'Pasuje · po użyciu dopłata ' + money(gift.dueGrosz)
      : 'Brak pasującej oferty w tym sklepie', gift ? 'pass' : 'warn'));
  }
  const plan = christmas && cards.map(card => giftPlanFor(product.id, card, book)).find(p => !!p);
  if (!plan || !offers.some(o => o.url === plan.url && simulatedTotal(o) === plan.dueTodayGrosz)) return { ...match, checks };
  return {
    ...match, giftPlan: plan,
    explanation: 'Spotkanie z Olą jest za dwa dni, a promocja zaczyna się za cztery. Możesz dziś podarować jej kartę razem z ofertą.',
    signals: [
      'Po symulowanym rabacie słuchawki kosztowałyby ' + money(plan.futureGrosz) +
        '. Na karcie zostałoby ' + money(plan.remainingGrosz) + '.',
      'Ola sama zdecyduje o zakupie. Karta zachowuje całą wartość do czasu jej użycia.',
    ],
    checks: [
      ...checks,
      check('policy', 'Termin wręczenia', plan.giftDate, 'pass'),
      check('registry', 'Symulacja promocji', plan.promotionDate + ' · ' + plan.code + ' · ' + plan.discountPercent + '% taniej', 'warn'),
      check('policy', 'Oszczędność', money(plan.savingGrosz) + ' · po terminie wręczenia', 'warn'),
      check('policy', 'Prezent na czas', 'Karta ' + plan.merchant + ' z linkiem do słuchawek', 'pass'),
    ],
  };
}
