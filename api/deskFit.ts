// Match the requested property to a fact in the listing. In particular, adjustable
// shelving or feet alone are not evidence of a height-adjustable work surface.
const requirements: [RegExp, RegExp][] = [
  [/\b(?:gaming\w*|dla gracz\w*|do gier|do grania)\b/, /\bgaming/],
  [/\b(?:narozn\w*|rogow\w*|w ksztalcie litery l|corner|l shaped)\b/, /\bnarozn/],
  [/\b(?:elektryczn\w*|electric)\b/, /\belektryczn/],
  [/\b(?:regulowan\w*(?! (?:polk|nog))(?: wysokosc\w*)?|(?:z )?regulacj\w* wysokosci|podnoszon\w*|na stojaco|siedz stoj|adjustable|standing|sit stand)\b/,
    /\bregulacj\w* wysokosci\b|\bsiedz stoj\b/],
  [/\b(?:dzieciec\w*|dla dzieci|dla dziecka|kids?|children)\b/, /\bdla dzieci\b/],
  [/\b(?:z nadstawka|nadstawk\w*)\b/, /\bnadstawk/],
  [/\b(?:z polk\w*|with shelf)\b/, /\bpolk/],
  [/\b(?:z szuflad\w*|with drawers?)\b/, /\bszuflad/],
  [/\b(?:z szafk\w*|z wysuwana szafka)\b/, /\bszafk/],
  [/\bblack\b/, /\bczarn/], [/\bwhite\b/, /\bbial/],
];
const accessory = /\b(?:blat|nog[ia]|podkladk\w*|kontener\w*|krzesl\w*|szuflad\w*|polk\w*|nadstawk\w*) (?:pod|do|na) biurk/;

const size = /\b(\d{2,3})\s*(?:cm\s*)?[x×]\s*(\d{2,3})(?:\s*(?:cm\s*)?[x×]\s*(\d{2,3}))?(?:\s*cm)?\b/i;
const measure = /\b(?:(szerok\w*|glebok\w*|wysok\w*) )?(?:(do|max|maks|maksymalnie|od|min|minimum|co najmniej) )?(\d{2,3}) ?cm\b(?: (szerok\w*|glebok\w*|wysok\w*))?/g;

export function deskFilter(request: string, input: string, products: { category: string; title: string }[]) {
  const handled = new Set<string>();
  const needed: RegExp[] = [];
  for (const [phrase, proof] of requirements) {
    const match = phrase.exec(request);
    if (!match) continue;
    handled.add(match[0].replaceAll(' ', ''));
    needed.push(proof);
  }
  // Keep the multiplication sign. Normalising it away would turn a size into
  // two unrelated numbers and let a compact model slip into a larger order.
  const dimensions = size.exec(input);
  const spans = dimensions ? [] : [...request.matchAll(measure)];
  if (dimensions) {
    handled.add(dimensions[0].toLowerCase().replace(/[\s×]/g, ''));
    handled.add(dimensions[0].toLowerCase().replace(/[\s×]|cm/g, ''));
  }
  for (const match of spans) {
    handled.add(match[3] + 'cm');
    handled.add(match[0].replaceAll(' ', ''));
  }
  // Select the longest named series. ALEX is also part of LAGKAPTEN / ALEX.
  const series = products.filter(p => p.category === 'desk')
    .map(p => /^ikea (.+?) \d+x/.exec(p.title)?.[1])
    .filter((name): name is string => !!name && (' ' + request + ' ').includes(' ' + name + ' '))
    .sort((a, b) => b.length - a.length)[0];
  const part = accessory.test(request);
  return {
    handled,
    matches(title: string, description: string) {
      if (part || !needed.every(test => test.test(description))) return false;
      if (series && !title.startsWith('ikea ' + series + ' ')) return false;
      if (!dimensions && !spans.length) return true;
      const offered = size.exec(title);
      if (!offered) return false;
      if (dimensions) return dimensions.slice(1).every((n, i) => !n || n === offered[i + 1]);
      return spans.every(([, before, relation, value, after]) => {
        const axis = before ?? after ?? 'szerokosc';
        const cm = Number(offered[axis.startsWith('glebok') ? 2 : axis.startsWith('wysok') ? 3 : 1]);
        const limit = Number(value);
        if (!relation) return cm === limit;
        return ['od', 'min', 'minimum', 'co najmniej'].includes(relation) ? cm >= limit : cm <= limit;
      });
    },
  };
}
