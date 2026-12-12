import type { GiftInterest } from './shop.ts';

// Only the fixed interest and category IDs can leave the family editor. Text
// typed into a profile is never a prompt, catalogue query or seller message.
export const focusLabels = {
  pets: 'akcesoria dla zwierząt', boardgame: 'planszówki', reader: 'czytniki', book: 'książki',
  headphones: 'słuchawki', speaker: 'głośniki', bike: 'rowery', smartwatch: 'zegarki', bottle: 'bidony',
  mug: 'kubki', lamp: 'lampki', blanket: 'koce', backpack: 'plecaki', powerbank: 'powerbanki', keyboard: 'klawiatury',
} as const;
type Focus = keyof typeof focusLabels;

// Keep pet names consistent in the family editor and server-side searches.
// In particular, "piesze wędrówki" describes hiking rather than a dog.
export const animalTopics = {
  cats: /\b(?:kot(?:a|em|y|u|ow|om|ami|ach|ek|k[aioue]|kow|kom|kiem|ce|ecz\w+)?|koci(?:e|a|at\w*|ak\w*|ar\w*|c\w*|ch|ego|ej)?|kocur\w*|mrucz\w*|cats?|kittens?|katzen?)\b/,
  pets: /\b(?:pies|ps(?:a|y|u|ow|om|em|ami|ach)|pies(?:ek|k\w+)|psi(?:ak\w*|e|a|ch|ego|ej|ar\w*)?|szczen\w+|dogs?|puppy|puppies|hund(?:e|es)?)\b/,
};

const topics: readonly [GiftInterest, RegExp, Focus?][] = [
  ['cats', animalTopics.cats, 'pets'],
  ['pets', animalTopics.pets, 'pets'],
  ['gaming', /\b(plansz\w*|szach\w*|karcian\w*|puzz\w*|lego|klock\w*|gry stol\w*|board ?games?)\b/, 'boardgame'],
  ['reading', /\b(e ?book\w*|czytnik\w*|kindle)\b/, 'reader'],
  ['reading', /\b(czyta\w*|lektur\w*|ksi(?:a|e)z\w*|powies\w*|poezj\w*|literat\w*|kryminal\w*|komiks\w*|fantas\w*|sci fi|mang\w*|book\w*|reading)\b/, 'book'],
  ['music', /\b(podcast\w*|audiobook\w*|slucha\w*|spotify|headphones?)\b/, 'headphones'],
  ['music', /\b(tanc\w*|taniec|karaoke|imprez\w*|glosnik\w*|dance)\b/, 'speaker'],
  ['music', /\b(muzy\w*|meloman\w*|koncert\w*|git(a|e)r\w*|pianin\w*|fortepian\w*|spiew\w*|winyl\w*|jazz\w*|rock\w*|hip hop|rap\w*|music)\b/, 'headphones'],
  ['sport', /\b(rower\w*|kolar\w*|gravel\w*|mtb|cycl\w*|bike\w*)\b/, 'bike'],
  ['sport', /\b(bieg\w*|maraton\w*|plywa\w*|fitness\w*|trenu\w*|jogging\w*|run(?:ning)?)\b/, 'smartwatch'],
  ['sport', /\b(?:jazd\w* konn\w*|jezdziectw\w*)\b/, 'bottle'],
  ['sport', /\b(sport\w*|trening\w*|silown\w*|pilk\w*|mecz\w*|futbol\w*|tenis\w*|koszykow\w*|siatkow\w*|jog[aei]|yoga|football|gym|nart\w*|wspin\w*)\b/, 'bottle'],
  ['home', /\b(kaw[ayoe]|kawosz\w*|herbat\w*|espresso|match[ae]|latte|kakao|coffee|tea|gotow\w*|piecze|pieczenie|kuchni\w*|wypiek\w*|cukierni\w*)\b/, 'mug'],
  ['home', /\b(rys\w*|malar\w*|malu\w*|malow\w*|haft\w*|diy|szyci\w*|szydel\w*|sztuk\w*|modelar\w*|rekodziel\w*|ceramik\w*|ogrod\w*|roslin\w*|kwiat\w*|lamp\w*|draw\w*|paint\w*)\b/, 'lamp'],
  ['home', /\b(?:na drutach|dzierga\w*|kaligraf\w*|robotki reczne)\b/, 'lamp'],
  ['home', /\b(dom(?:u|ow\w*)?|przytul\w*|serial\w*|film\w*|relaks\w*|odpoczy\w*|koc(?:e|em|yk\w*)?|netflix|movies?)\b/, 'blanket'],
  ['travel', /\b(podroz\w*|wedro\w*|gor(?:y|ach|skie\w*|ski\w*)|wyciecz\w*|trekk\w*|wypraw\w*|turyst\w*|camp\w*|biwak\w*|szlak\w*|las(?:u|em|y|ach)?|spacer\w*|namiot\w*|wedk\w*|travel\w*|hiking|outdoor\w*)\b/, 'backpack'],
  ['travel', /\b(?:lowi\w* ryb\w*|piesze wycieczki)\b/, 'backpack'],
  ['tech', /\b(fotogra\w*|zdjec\w*|nagryw\w*|vlog\w*|kamera\w*|dron\w*|aparat\w*|photo\w*)\b/, 'powerbank'],
  ['tech', /\b(program\w*|kodowa\w*|pisz\w*|pisani\w*|informaty\w*|coding|programming)\b/, 'keyboard'],
  ['gaming', /\b(gracz\w*|grac|gry|gier\w*|gaming\w*|grani\w*|gra w|konsole?|esport\w*|minecraft|fortnite|roblox|games?|gamer\w*)\b/],
  ['tech', /\b(tech\w*|smart\w*|gadget\w*|gadzet\w*|elektroni\w*|kompute\w*|telefon\w*|roboty\w*|rozklad\w*|majsterk\w*)\b/],
];

export function positiveTopics(input: string) {
  return input.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/\b(?:nie (?:lubi\w*|znosi\w*|cierpi\w*|chce|interesuje\w*)|unika\w*|nienawidzi\w*)\b.*?(?=\b(?:ale|lecz|tylko|za to|uwielbia|lubi|kocha|woli)\b|[,;.!?\n]|$)/g, ' ')
    .replace(/\b(?:nie|bez|zamiast|oprocz) (?:dla )?([a-z]+)\b/g, (phrase, word: string) =>
      animalTopics.pets.test(word) || animalTopics.cats.test(word) ? ' ' : phrase)
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

export function readHobbies(input: string) {
  const clean = positiveTopics(input);
  const interests = new Set<GiftInterest>();
  const focus = new Set<Focus>();
  for (const [interest, match, kind] of topics) {
    if (!match.test(clean)) continue;
    if (interests.size === 4 && !interests.has(interest)) continue;
    interests.add(interest);
    if (kind && focus.size < 4) focus.add(kind);
  }
  return { interests: [...interests], focus: [...focus] };
}
