// The diagonal belongs to the screen, never to a price, refresh rate, year or SKU.
const diagonal = /\b(?:(od|min|minimum|co najmniej|do|max|maks|maksymalnie) )?(\d{2,3}) ?(?:cal(?:e|i|a|ow\w*)?|inch(?:es)?)\b/g;
const accessory = /\b(?:uchwyt|pilot|kabel|kabl|stojak|szafk|anten|dekoder|wieszak|ramk|nozk|pokrow)\w*\b/;
const features: [RegExp, RegExp][] = [
  [/\b(?:4k|uhd|ultra hd)\b/, /\b4k\b/],
  [/\b8k\b/, /\b8k\b/],
  [/\b(?:full hd|fhd)\b/, /\bfull hd\b/],
  [/\bhd ready\b/, /\bhd ready\b/],
  [/\b(?:smart tv|smarttv)\b/, /\b(?:smart tv|google tv|android tv|webos|tizen|titan os|vidaa)\b/],
  [/\bgoogle tv\b/, /\bgoogle tv\b/],
  [/\bandroid\b/, /\bandroid tv\b/],
  [/\bweb ?os\b/, /\bwebos\b/],
  [/\btitan ?os\b/, /\btitan os\b/],
  [/\btizen(?: ?os)?\b/, /\btizen(?:os)?\b/],
  [/\bvidaa(?: ?os)?\b/, /\bvidaa(?:os)?\b/],
  [/\bambilight\b/, /\bambilight\b/],
  [/\bdolby vision\b/, /\bdolby vision\b/],
];

export function tvFilter(request: string, input: string) {
  const measurements = [...request.matchAll(diagonal)];
  const symbol = /\b(\d{2,3})\s*(?:["″”]|'')/.exec(input)?.[1];
  const bare = /\b(?:tv|telewizor|television|oled|led|qled|uled|qned|uhd|4k) (\d{2,3})(?=$| (?:do|za|w|z|4k|oled|qled)\b)/.exec(request)?.[1];
  const inches = measurements.length ? undefined : symbol ?? bare;
  const refresh = /\b(\d{2,3}) ?hz\b/.exec(request)?.[1];
  const frequency = refresh ? new RegExp('\\b' + refresh + ' ?hz\\b') : undefined;
  const panel = /\b(neo qled|mini ?led|oled|qled|qned|uled|led)\b/.exec(request)?.[1]?.replace('miniled', 'mini led');
  // Keep the variant after a slash. A different regional version must not be substituted.
  const variant = /\b([a-z0-9]*[a-z][a-z0-9]*\d[a-z0-9]*)\s*\/\s*(\d+)\b/i.exec(input);
  const needed: RegExp[] = [];
  const handled = new Set<string>();
  const consume = (term: string) => {
    for (const part of term.split(' ')) handled.add(part);
    handled.add(term.replaceAll(' ', ''));
  };
  for (const match of measurements) consume(match[0]);
  for (const [phrase, proof] of features) {
    const match = phrase.exec(request);
    if (!match) continue;
    consume(match[0]);
    needed.push(proof);
  }
  if (inches) handled.add(inches);
  if (panel) handled.add(panel.replaceAll(' ', ''));
  if (refresh) handled.add(refresh + 'hz');
  return {
    handled,
    matches(title: string, description: string) {
      if (accessory.test(request) || !needed.every(test => test.test(description))) return false;
      if (variant && !(' ' + title + ' ').includes(' ' + variant[1]!.toLowerCase() + ' ' + variant[2] + ' ')) return false;
      if (panel && !(' ' + description + ' ').includes(' ' + panel + ' ')) return false;
      if (frequency && !frequency.test(description)) return false;
      const offered = /\b(\d{2,3}) cal[ei]\b/.exec(description)?.[1];
      if (inches && offered !== inches) return false;
      return measurements.every(([, relation, value]) => {
        if (!relation) return offered === value;
        return ['od', 'min', 'minimum', 'co najmniej'].includes(relation)
          ? Number(offered) >= Number(value) : Number(offered) <= Number(value);
      });
    },
  };
}
