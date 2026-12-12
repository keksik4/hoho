import type { CatalogItem, GiftInterest, Inspiration } from '../shared/shop.ts';
import { wantsLowestPrice } from './productRanking.ts';
import { ratingSource, simulatedTotal } from '../shared/shipping.ts';

type Fit = { strength: 1 | 2 | 3; reason: string };

// Use the original catalogue attributes, never a classifier's description.
// Direct evidence of the intended use outranks a generally useful feature.
function headphones(text: string, interest: GiftInterest): Fit | undefined {
  const wireless = /\b(?:bezprzewodow|bluetooth|wireless|tws)/i.test(text);
  const anc = /\bANC\b|aktywna redukcja hałasu/i.test(text) && !/\bbez (?:ANC|redukcji)/i.test(text);
  const runtime = /\bdo \d+ h (?:odtwarzania|pracy|z ANC)\b/i.exec(text)?.[0].toLowerCase().replace('anc', 'ANC');
  if (interest === 'sport' && wireless) {
    if (/\bsport\b/i.test(text)) return { strength: 3, reason: 'Na trening bez kabla · seria Sport' };
    if (/\bTWS\b/i.test(text)) return { strength: 2, reason: 'Na trening · TWS bez przewodu między słuchawkami' };
    return { strength: 1, reason: 'Na trening · połączenie bezprzewodowe' };
  }
  if (interest === 'travel') {
    if (anc && runtime) return { strength: 3, reason: 'W podróży · redukcja hałasu, ' + runtime };
    if (anc) return { strength: 2, reason: 'Na podróż pociągiem · aktywna redukcja hałasu' };
    if (runtime) return { strength: 1, reason: 'Na długą trasę · ' + runtime };
  }
  if (interest === 'music') {
    if (/JBL Pure Bass/i.test(text)) return { strength: 3, reason: 'Do słuchania muzyki · brzmienie JBL Pure Bass' };
    if (anc) return { strength: 2, reason: 'Do słuchania muzyki w hałasie · aktywna redukcja szumów' };
    if (runtime) return { strength: 1, reason: 'Na długie playlisty · ' + runtime };
  }
  if (interest === 'gaming') {
    if (/z mikrofonem i dźwiękiem przestrzennym 7\.1/i.test(text)) {
      return { strength: 3, reason: 'Do gry zespołowej · mikrofon i dźwięk przestrzenny 7.1' };
    }
    if (/dla graczy/i.test(text)) return { strength: 2, reason: 'Model z serii słuchawek dla graczy' };
    if (/wbudowany mikrofon/i.test(text)) return { strength: 1, reason: 'Do rozmów w drużynie · wbudowany mikrofon' };
  }
  if (interest === 'tech') {
    const bluetooth = /\bBluetooth \d+\.\d+/i.exec(text)?.[0];
    if (bluetooth) return { strength: 2, reason: 'Połączenie bezprzewodowe · ' + bluetooth };
  }
  return undefined;
}

function backpack(features: string[], interests: GiftInterest[]): Fit | undefined {
  const laptop = features.find(f => /laptop|notebook/i.test(f));
  const capacity = features.find(f => /\b\d+(?:,\d+)?\s*(?:l|litr\w*)$/i.test(f));
  const straps = features.find(f => /paski kompresyjne|mocowanie do walizki|pas(?:ek)? do walizki/i.test(f));
  const compartment = features.find(f => /na (?:buty|obuwie|bidon|butelkę)/i.test(f));
  const travel = interests.includes('travel');
  const sport = interests.includes('sport');
  if (travel && sport && straps && compartment) {
    return { strength: 3, reason: 'Na wyjazd i trening · ' + straps.toLowerCase() + ' · ' + compartment.toLowerCase() };
  }
  if (travel && straps) return { strength: 3, reason: 'W podróży · ' + straps.toLowerCase() };
  if (sport && compartment) return { strength: 3, reason: 'Na trening · ' + compartment.toLowerCase() };
  if ((travel || sport) && capacity && features.some(f => /na krótkie wędrówki/i.test(f))) {
    const weight = features.find(f => /^Masa \d+ g$/.test(f));
    return { strength: 2, reason: 'Na krótkie wędrówki · ' + capacity + (weight ? ', ' + weight.slice(5) : '') };
  }
  if (laptop && (travel || interests.includes('tech'))) {
    return { strength: 2, reason: (travel ? 'Na wyjazd ze sprzętem · ' : 'Do przenoszenia sprzętu · ') + laptop.toLowerCase() };
  }
  if (capacity && travel) return { strength: 1, reason: 'Miejsce na bagaż · ' + capacity.toLowerCase() };
  if (capacity && sport) return { strength: 1, reason: 'Miejsce na strój sportowy · ' + capacity.toLowerCase() };
  return undefined;
}

function evidence(item: CatalogItem, text: string, interest: GiftInterest): Fit | undefined {
  const { category, features } = item;
  if (category === 'headphones') return headphones(text, interest);
  if (category === 'speaker') {
    const protection = features.find(f => /^IP6[78]$/.test(f));
    const runtime = features.find(f => /^Do \d+ h pracy$/.test(f));
    if (protection && (interest === 'travel' || interest === 'sport')) {
      return { strength: 2, reason: 'Do słuchania w plenerze · stopień ochrony ' + protection };
    }
    if (runtime && interest === 'music') return { strength: 2, reason: 'Na długie playlisty · ' + runtime.toLowerCase() };
  }
  if (category === 'shoes' && interest === 'sport') {
    const type = features.find(f => /^(?:Do biegania|Treningowe|Buty do koszykówki)/i.test(f));
    if (type) return { strength: 3, reason: 'Obuwie sportowe · ' + type.toLowerCase() };
  }
  if (category === 'skates' && (interest === 'sport' || interest === 'travel')) {
    if (features.includes('Dla dzieci') && features.includes('Regulowane')) {
      return { strength: 3, reason: 'Dla dziecka · regulowany rozmiar' };
    }
    if (interest === 'travel' && /Urban\/Street/.test(text)) {
      return { strength: 3, reason: 'Na miejskie trasy · model do jazdy ulicznej' };
    }
    if (features.includes('Fitness') && features.includes('Szyna aluminiowa')) {
      return { strength: 3, reason: 'Do treningu · rolki fitness z aluminiową szyną' };
    }
    if (features.includes('Fitness') || features.includes('Rekreacyjne')) {
      return { strength: 2, reason: 'Do jazdy rekreacyjnej · model sportowy' };
    }
  }
  if (category === 'bike') {
    if (interest === 'sport' && /\bMTB\b/.test(text)) return { strength: 3, reason: 'Na górskie trasy · rower MTB' };
    if (interest === 'travel' && /trekkingow/i.test(text)) return { strength: 3, reason: 'Na wycieczki · rower trekkingowy' };
  }
  if (category === 'reader') {
    if (interest === 'reading' && features.includes('Automatyczne podświetlenie')) {
      return { strength: 3, reason: 'Do czytania po zmroku · automatyczne podświetlenie' };
    }
    if (interest === 'travel' && features.includes('Ekran 6″')) return { strength: 2, reason: 'Do torby na podróż · ekran 6″' };
  }
  if (category === 'laptop' && interest === 'gaming') {
    const graphics = features.find(f => /^GeForce RTX/.test(f));
    if (graphics) return { strength: 3, reason: 'Do gier · karta graficzna ' + graphics };
  }
  if (category === 'toaster' && interest === 'home') {
    if (/ruszt do (?:podgrzewania )?bułek/i.test(text)) return { strength: 3, reason: 'Na domowe śniadanie · ruszt do bułek' };
    if (features.includes('Wyjmowana tacka na okruchy')) return { strength: 2, reason: 'Łatwiejsze sprzątanie · wyjmowana tacka na okruchy' };
  }
  return undefined;
}

const juniorModel = /dzieci|najmłodsz|junior|młodzież|\bkids?\b/i;

// An explicitly requested model
// remains selectable even if we cannot recommend it for this recipient.
function compatible(item: CatalogItem, text: string, { ageGroup, gender }: Inspiration) {
  const junior = juniorModel.test(text);
  if (ageGroup === 'child' && !junior) return false;
  if (ageGroup && ageGroup !== 'child' && junior && !(ageGroup === 'teen' && /młodzież/i.test(text))) return false;
  if (item.category === 'shoes' || item.category === 'bike' || item.category === 'skates') {
    if (gender === 'female' && /męsk|chłopc/i.test(text)) return false;
    if (gender === 'male' && /damsk|dziewcz/i.test(text)) return false;
  }
  return true;
}

function fit(item: CatalogItem, text: string, profile: Inspiration): Fit | undefined {
  const first = item.offers[0];
  if (!first || first.shippingGrosz === undefined || simulatedTotal(first) > profile.limitGrosz) return;
  if (item.category === 'backpack') return backpack(item.features, profile.interests);
  let best: Fit | undefined;
  for (const interest of profile.interests) {
    const match = evidence(item, text, interest);
    if (match && (!best || match.strength > best.strength)) best = match;
  }
  if (!best && profile.ageGroup === 'child' && /\bJunior\b/i.test(text)) return { strength: 1, reason: 'Dla dziecka · seria Junior' };
  return best;
}

// Only reorder whole models. Equal matches retain their incoming price
// or budget order. Neither shop selection nor the signed-off total changes.
export function rankForProfile(items: CatalogItem[], profile: Inspiration, request: string): CatalogItem[] {
  const ranked = items.map(item => {
    const text = [item.title, ...item.features].join(' · ');
    const suitable = compatible(item, text, profile);
    const rating = ratingSource(item.offers, profile.limitGrosz)?.rating;
    const weak = !!rating && rating.score < 4;
    const match = suitable && !weak ? fit(item, text, profile) : undefined;
    return { item, match, junior: juniorModel.test(text), priority: weak ? -2 : match?.strength ?? (suitable ? 0 : -1) };
  });
  // Keep the requested SKU when it is the only result, but never mix in
  // adult alternatives when a children's model is available for this child.
  if (profile.ageGroup === 'child') {
    const junior = ranked.filter(row => row.junior);
    if (junior.length) ranked.splice(0, ranked.length, ...junior);
  }
  // Hide children's variants for adults when suitable alternatives exist.
  // An explicit model or a request for children's sizes stays selectable.
  if (profile.ageGroup === 'adult' || profile.ageGroup === 'senior') {
    const suitable = ranked.filter(row => !row.junior);
    if (suitable.length && !/\b(?:dzieci\w*|junior|kids?|child\w*)\b/.test(request)) {
      ranked.splice(0, ranked.length, ...suitable);
    }
  }
  if (!wantsLowestPrice(request)) {
    ranked.sort((a, b) => b.priority - a.priority);
  }
  return ranked.map(({ item, match }) => match
    ? { ...item, suggestion: { reason: match.reason, personIndex: 0 } }
    : item);
}
