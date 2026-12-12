import { storefronts } from '../shared/storefronts.ts';
import type { CatalogItem, CatalogOffer, GiftInterest, GiftUse, Inspiration, Intent, Item, Result } from '../shared/shop.ts';
import { check, money } from './checks.ts';
import { ClientError } from './contracts.ts';
import { matchGift, preferGift } from './gifts.ts';
import { market, publicProduct, selection, type Category, type PriceBook } from './market.ts';
import type { Refresh } from './public-prices.ts';
import { petFor, petType, shoeFilter } from './search.ts';
import { byOfferPrice, mixedShippingNotice } from '../shared/shipping.ts';

type Options = Extract<Intent, { kind: 'assist' }> & {
  delivery?: 'any' | 'known' | 'free';
  shoeRequest?: string;
};
type Match = Omit<Result, 'evidence'> & { reason: 'CATALOG_MATCH' | 'NO_MATCH'; writes: 0 };

// A category must have a concrete use for the selected interest. No unrelated filler.
const uses: Record<GiftInterest, Partial<Record<Category, string>>> = {
  music: { headphones: 'Do słuchania muzyki w drodze', speaker: 'Do wspólnego słuchania muzyki' },
  reading: { book: 'Na kolejny wieczór z książką', reader: 'Na kilka lektur w jednym urządzeniu',
    lamp: 'Do czytania po zmroku', tablet: 'Do czytania na ekranie' },
  travel: { backpack: 'Na bagaż podręczny', powerbank: 'Do ładowania telefonu w trasie',
    bottle: 'Na napój w podróży', headphones: 'Do słuchania w pociągu' },
  sport: { bottle: 'Na wodę na trening', smartwatch: 'Na trening z zegarkiem',
    bike: 'Na wycieczki rowerowe', backpack: 'Na rzeczy na trening', shoes: 'Obuwie sportowe' },
  gaming: { boardgame: 'Do wspólnej gry przy stole', mouse: 'Do sterowania w grach na komputerze',
    keyboard: 'Do grania na komputerze', monitor: 'Do stanowiska gracza', headphones: 'Do słuchania dźwięku z gry' },
  home: { mug: 'Do porannej kawy w domu', lamp: 'Do oświetlenia biurka',
    blanket: 'Na wieczór na kanapie', boardgame: 'Na domowy wieczór z grą', speaker: 'Do muzyki w domu' },
  tech: { powerbank: 'Do ładowania sprzętu poza domem', keyboard: 'Do pracy przy komputerze',
    mouse: 'Do obsługi komputera', smartwatch: 'Do noszenia na co dzień', tablet: 'Do aplikacji na większym ekranie',
    monitor: 'Do rozbudowy stanowiska', phone: 'Do aplikacji mobilnych', laptop: 'Do pracy w podróży' },
  pets: { pets: 'Dla psa' },
  cats: { pets: 'Dla kota' },
};

function suits(tag: GiftInterest, item: CatalogItem) {
  return item.category === 'pets' ? petFor(item) === tag : !!uses[tag][item.category as Category];
}

// Defaults are for an empty profile only. Explicit interests and product
// requests are never replaced with an age-based list.
const general: Record<NonNullable<Inspiration['ageGroup']>, { interests: GiftInterest[]; focus: Category[] }> = {
  child: { interests: ['gaming', 'music', 'reading'], focus: ['boardgame', 'book', 'headphones'] },
  teen: { interests: ['music', 'gaming', 'tech'], focus: ['headphones', 'boardgame', 'speaker'] },
  adult: { interests: ['home', 'travel'], focus: ['mug', 'bottle', 'blanket', 'powerbank'] },
  senior: { interests: ['reading', 'home'], focus: ['book', 'lamp', 'blanket'] },
};

function profileFilter({ inspiration, shoeRequest = '' }: Options) {
  const profile = inspiration?.mode === 'ideas' ? inspiration : undefined;
  const shoes = shoeFilter(shoeRequest);
  const age = /\b(?:dziec|junior|nastolat|mlodziez|dorosl|niemowl|dziewcz|chlop|dla biegacz|damsk|mesk)/.test(shoeRequest)
    ? undefined : profile?.ageGroup;
  const gender = /\b(?:damsk|mesk|kobiec|dla (?:biegacz|kobiet|mezczyzn|pan|dziewcz|chlop))/.test(shoeRequest)
    ? undefined : profile?.gender;
  return (item: CatalogItem) => {
    if (item.category === 'shoes' && !shoes(item)) return false;
    if (!profile) return true;
    const text = [item.title, ...item.features].join(' ').toLowerCase();
    const junior = /dzieci|najmłodsz|junior|młodzież/.test(text);
    if (age === 'child') {
      if (/dorosł|18\+|kryminał|romans/.test(text)) return false;
      if (['headphones', 'shoes', 'bike'].includes(item.category) && !junior) return false;
      if (item.category === 'boardgame' && !item.features.some(f => /^Od \d+ lat/.test(f))) return false;
      if (!profile.interests.length && !general.child.focus.includes(item.category as Category)) return false;
    }
    if ((age === 'adult' || age === 'senior') && junior) return false;
    if (age === 'teen' && junior && !/młodzież/.test(text)) return false;
    if (item.category === 'shoes' || item.category === 'bike') {
      if (gender === 'female' && /męsk|chłopc/.test(text)) return false;
      if (gender === 'male' && /damsk|dziewcz/.test(text)) return false;
    }
    return true;
  };
}

type Candidate = {
  item: CatalogItem;
  model: string;
  type: string;
  total: number;
  first: CatalogOffer;
};
type Pick = { candidate: Candidate; interest: GiftInterest; gift?: GiftUse };
type Person = { personIndex: number; interests: GiftInterest[]; pool: Candidate[]; picks: Pick[] };

function family(item: CatalogItem) {
  // Avoid offering a second colour of the same model as a separate idea.
  return item.title.toLocaleLowerCase('pl')
    .replace(/\b(?:czarn[ey]|biał[ey]|niebiesk[ie]+|srebrn[ey]|różow[ey]|anc)\b/gu, '')
    .replace(/\s+/g, ' ').trim();
}

function inventory(book: PriceBook, profiles: GiftInterest[][], options: Options, limit: number) {
  const relevant = [...new Set(profiles.flat())];
  const stores = new Set(options.stores);
  const delivery = options.delivery ?? 'any';
  const fits = profileFilter(options);
  const counts = new Map<string, number>();
  const candidates: Candidate[] = [];
  for (const product of market) {
    if (!relevant.some(tag => suits(tag, product)) || !fits(product)) continue;
    const valid = book.offers(product).filter(offer =>
      (!stores.size || stores.has(offer.store)) && (offer.condition === 'new' || options.includeUsed) &&
      (delivery === 'any' || (delivery === 'free' ? offer.shippingGrosz === 0 : offer.shippingGrosz !== undefined)));
    if (!valid.length) continue;
    for (const { store } of valid) counts.set(store, (counts.get(store) ?? 0) + 1);

    // Reuse the simulated checkout amount. A gift card never stretches the limit.
    const id = selection(product, valid);
    const quote = publicProduct(id, book);
    if (!quote || quote.totalGrosz > limit) continue;
    const offers = quote.deals.map(deal => valid.find(o => o.url === deal.url)!);
    const item = { ...product, id, offers };
    const type = product.category === 'pets' ? petType(product) : product.category;
    candidates.push({ item, type, model: family(item), total: quote.totalGrosz, first: offers[0]! });
  }
  return { candidates, sources: [...counts].map(([store, count]) => ({ store, count })) };
}

function reason({ candidate, interest }: Pick) {
  const { item, first } = candidate;
  const purpose = item.category === 'pets' ? petType(item) : uses[interest][item.category as Category]!;
  const details = item.features.filter(text => text !== purpose && text !== 'Dla kota');
  const fact = details.find(text => /\d|regul|logiczn|kieszeń|redukcj|bezprzewodow/i.test(text)) ?? details[0];
  const insight = first.rating?.insights;
  const proof = insight?.pros[0] ? 'Opinie (' + insight.sampleSize + ') · ' + insight.pros[0]
    : details.find(text => text !== fact && !/^(?:bia[łl]|czarn|niebiesk|różow|książka$|gra planszowa$)/iu.test(text));
  return [...new Set([purpose, fact, proof].filter(Boolean))].join(' · ');
}

// Maximum number of distinct gifts still assignable in this round (at most eight people).
// Reassign an earlier match when that frees the only available option for someone else.
function capacity(people: Set<Person>, excluded?: Candidate) {
  const owners = new Map<Candidate, Person>();
  function place(person: Person, seen: Set<Candidate>): boolean {
    for (const candidate of person.pool) {
      if (candidate === excluded || seen.has(candidate)) continue;
      seen.add(candidate);
      const owner = owners.get(candidate);
      if (!owner || place(owner, seen)) {
        owners.set(candidate, person);
        return true;
      }
    }
    return false;
  }
  for (const person of people) place(person, new Set());
  return owners.size;
}

function assign(profiles: GiftInterest[][], candidates: Candidate[], cards: Item[], focus?: string[][], singleLimit = 3) {
  const slots = profiles.length === 1 ? singleLimit : profiles.length <= 3 ? 2 : 1;
  const people: Person[] = profiles.map((interests, personIndex) => ({
    personIndex, interests, picks: [],
    pool: candidates.filter(c => interests.some(tag => suits(tag, c.item))),
  }));
  const usedModels = new Set<string>();
  const usedTypes = new Set<string>();
  const usedIds = new Set<string>();
  const usedCards = new Set<string>();

  // One choice per person before any alternatives. Serve the narrowest remaining selection first.
  for (let round = 0; round < slots; round++) {
    const waiting = new Set(people);
    while (waiting.size) {
      for (const person of waiting) person.pool = person.pool.filter(c =>
        !usedIds.has(c.item.id) && !person.picks.some(p => p.candidate.model === c.model));
      const person = [...waiting].sort((a, b) => a.pool.length - b.pool.length)[0]!;
      waiting.delete(person);
      const covered = new Set(person.picks.map(p => p.interest));
      const ranked = person.pool.map(candidate => {
        const { item, type, total, first } = candidate;
        const category = item.category as Category;
        const tags = person.interests.filter(tag => suits(tag, item));
        const interest = tags.find(tag => !covered.has(tag)) ?? tags[0]!;
        const card = matchGift(cards, first.store, total);
        const gift = card && !usedCards.has(card.itemId) ? card : undefined;
        return {
          candidate, interest, gift,
          preferred: !!focus?.[person.personIndex]?.includes(category),
          freshInterest: !covered.has(interest),
          freshType: !person.picks.some(p => p.candidate.type === type),
          variety: !usedTypes.has(type),
          distinct: !usedModels.has(candidate.model),
          priority: Object.keys(uses[interest]).indexOf(category),
          reviewed: !!first.rating?.insights?.sampleSize,
        };
      });
      // Relevance and diversity come before savings. Price breaks ties between comparable gifts.
      ranked.sort((a, b) =>
        Number(b.preferred) - Number(a.preferred) ||
        Number(b.freshInterest) - Number(a.freshInterest) ||
        Number(b.freshType) - Number(a.freshType) ||
        Number(b.distinct) - Number(a.distinct) ||
        Number(b.variety) - Number(a.variety) ||
        Number(!!b.gift) - Number(!!a.gift) ||
        a.priority - b.priority ||
        Number(b.reviewed) - Number(a.reviewed) ||
        byOfferPrice(a.candidate.first, b.candidate.first) ||
        a.candidate.item.id.localeCompare(b.candidate.item.id, 'pl'));
      // If every option costs one remaining match, any choice preserves the maximum.
      const possible = capacity(waiting);
      const best = ranked.find(pick => capacity(waiting, pick.candidate) === possible) ?? ranked[0];
      if (!best) continue;
      const { candidate, interest, gift } = best;
      person.picks.push({ candidate, interest, ...(gift ? { gift } : {}) });
      usedIds.add(candidate.item.id);
      usedModels.add(candidate.model);
      usedTypes.add(candidate.type);
      if (gift) usedCards.add(gift.itemId);
    }
  }
  return people;
}


export async function ideas(book: PriceBook, cards: Item[], options: Options, refresh?: Refresh): Promise<Match> {
  const form = options.inspiration;
  if (!form) throw new ClientError(400, 'Wybierz zainteresowania i ustaw limit na osobę.');
  const { limitGrosz, interests, others = [] } = form;
  const fallback = form.mode === 'ideas' && !interests.length ? general[form.ageGroup ?? 'adult'] : undefined;
  const profiles = [fallback?.interests ?? interests, ...others];
  const focus = fallback && !form.focus?.[0]?.length ? [fallback.focus] : form.focus;
  let { candidates, sources } = inventory(book, profiles, options, limitGrosz);

  let refreshed = 0;
  let unavailable = false;
  if (refresh && candidates.length) {
    // Public price requests must not depend on the user's card balances or merchants.
    const shortlist = assign(profiles, candidates, [], focus).flatMap(p => p.picks.map(pick => pick.candidate.first))
      .filter(o => o.condition === 'new').slice(0, 6);
    if (shortlist.length) {
      let readings: Awaited<ReturnType<Refresh>> | undefined;
      try { readings = await refresh(shortlist); } catch { unavailable = true; }
      if (readings) refreshed = book.observe(shortlist, readings);
      ({ candidates, sources } = inventory(book, profiles, options, limitGrosz));
    }
  }

  // Only after refreshing public quotes may the wallet break ties.
  const personalized = candidates.map(candidate => {
    const offers = preferGift(candidate.item.offers, cards);
    return offers === candidate.item.offers ? candidate
      : { ...candidate, first: offers[0]!, item: { ...candidate.item, offers } };
  });
  const people = assign(profiles, personalized, cards, focus, form.mode === 'ideas' ? 30 : 3);
  const items = people.flatMap(({ personIndex, picks }) => picks.map(pick => ({
    ...pick.candidate.item,
    suggestion: { personIndex, reason: reason(pick), ...(pick.gift ? { gift: pick.gift } : {}) },
  })));
  const missing = people.filter(p => !p.picks.length).map(p => p.personIndex + 1);
  const matchedCard = items.some(item => item.suggestion.gift);
  const signals: string[] = [];
  if (form.mode === 'ideas' && form.ageGroup === 'child' && items.length) {
    signals.push('Przed wyborem sprawdź oznaczenie wieku przy produkcie.');
  }
  if (items.some(item => item.category === 'shoes')) signals.push('Rozmiar i dostępność butów sprawdź w sklepie.');
  if (unavailable) signals.push('Nie udało się odświeżyć cen. Sprawdź datę odczytu przy ofercie.');
  if (items.some(item => item.offers.some(o => o.shippingGrosz === undefined))) {
    signals.push(mixedShippingNotice);
  }
  if (matchedCard) signals.push('Ceny przed użyciem kart mieszczą się w limicie. Karty pozostają w portfelu.');
  if (missing.length && items.length) {
    signals.push('Brak osobnego pomysłu w limicie dla ' + (missing.length === 1 ? 'osoby' : 'osób') + ' nr ' + missing.join(', ') + '.');
  }

  return {
    decision: 'review', writes: 0, reason: items.length ? 'CATALOG_MATCH' : 'NO_MATCH',
    explanation: items.length
      ? 'Pomysły do ' + money(limitGrosz) + ' na osobę. Wybierz prezent, żeby sprawdzić szczegóły.'
      : 'Brak pasujących prezentów do ' + money(limitGrosz) + ' na osobę. Zmień zainteresowania lub filtry sklepów.',
    signals, catalog: { total: items.length, limitGrosz, items, sources, ...(form.mode === 'ideas' ? { ideas: true } : {}) },
    checks: [
      check('registry', 'Źródła', 'Sprawdzone sklepy · ' + storefronts(sources).length, sources.length ? 'pass' : 'warn'),
      check('registry', 'Ceny', refreshed ? 'Odczyty ze stron sklepów · ' + refreshed : 'Zapisane odczyty z datą',
        unavailable ? 'warn' : 'pass'),
      check('policy', 'Limit na osobę', money(limitGrosz) + ' przed użyciem karty', items.length ? 'pass' : 'warn'),
      check('registry', 'Osoby z dopasowaniem', (people.length - missing.length) + ' z ' + people.length,
        missing.length ? 'warn' : 'pass'),
      check('registry', 'Karty podarunkowe', matchedCard ? 'Dopasowano bez obciążenia' : 'Bez użycia kart', 'pass'),
    ],
  };
}
