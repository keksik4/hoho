import { cityNames, eventLimits, eventWords as fold, isEventUrl, type EventQuery, type EventSource } from '../../shared/events.ts'

type Card = [start: string, city: string, name: string, url: string, keywords: string, end?: string]

const concert = 'koncert koncerty concert concerts muzyka'
const festival = 'festiwal festiwale festival muzyka'
const theatre = 'teatr spektakl przedstawienie'
const ticketmaster = 'https://www.ticketmaster.pl/event/'
const kupbilecik = 'https://www.kupbilecik.pl/pl/event/'
const metro = 'https://www.ebilet.pl/teatr/musicale/metro-jubileusz?city='
const zorza = 'https://www.ebilet.pl/muzyka/festiwale/zorza?city='
const eventim = 'https://www.eventim.pl/event/'
const ergo = concert + ' ergo arena sopot sopocie'
const sanah = 'sanah letnią porą'

// Public event pages checked on 12 December 2026. A date says nothing about seat availability.
const cards: Card[] = [
  ['2027-01-04', 'Kraków', 'Noworoczna Gala – Koncert Wiedeński',
    kupbilecik + '209203/krakow/noworoczna-gala-koncert-wiedenski', concert],
  ['2027-01-09', 'Warszawa', 'Jasna 1 - DJ ZAMOCNO b2b max whatever, Abrew b2b DOMEL, EMILIA CHAN b2b MATRIX3K',
    'https://ra.co/events/2601490', concert + ' jasna jeden mugshot switch deetron soulmate'],
  ['2027-01-15', 'Zakopane', 'Puchar Świata w skokach narciarskich',
    'https://www.ebilet.pl/sport/pozostale/skoki-narciarskie', 'sport skoki narciarskie', '2027-01-17'],
  ['2027-01-16', 'Gliwice', 'WWE Royal Road to Rumble Supershow',
    ticketmaster + 'wwe-royal-road-to-rumble-supershow-bilety/2000201172', 'sport wrestling'],
  ['2027-01-22', 'Gdynia', 'Zippy Ogar - Flama Tour',
    ticketmaster + 'zippy-ogar--flama-tour-2027-bilety/1660395343', concert + ' ucho'],
  ['2027-02-03', 'Wrocław', 'The Rasmus – Weirdo Tour',
    ticketmaster + 'the-rasmus-weirdo-tour-bilety/78074411', concert],
  ['2027-02-04', 'Kraków', 'IEM Kraków – CS2 ESL Pro Tour Championship',
    'https://www.ticketmaster.pl/artist/iem-krakow-bilety/1321404', 'sport esport e-sport', '2027-02-07'],
  ['2027-02-10', 'Warszawa', 'Królewski Balet Klasyczny – Jezioro Łabędzie',
    kupbilecik + '224113/warszawa/krolewski-balet-klasyczny-jezioro-labedzie', theatre],
  ['2027-02-20', 'Katowice', 'Musical Metro! To już 35 lat!', metro + 'Katowice', theatre],
  ['2027-03-10', 'Łódź', 'Shen Yun', kupbilecik + '230556/lodz/shen-yun-2027', theatre],
  ['2027-03-27', 'Gdańsk', 'Shen Yun', kupbilecik + '231126/gdansk/shen-yun-2027', theatre],
  ['2027-04-18', 'Łódź', 'Hype Disco Festiwal',
    ticketmaster + 'festiwal-muzyki-disco-lodz-hype-disco-festiwal-bilety/1229162271', festival],
  ['2027-04-24', 'Gliwice', 'Hot Wheels Monster Trucks Live – Colour Bash',
    ticketmaster + 'hot-wheels-monster-trucks-live-colour-bash-bilety/1223097322', 'widowisko'],
  ['2027-05-12', 'Łódź', 'Eric Clapton', ticketmaster + 'eric-clapton-bilety/1755857939', concert],
  ['2027-05-15', 'Poznań', 'Musical Metro! To już 35 lat!', metro + 'Pozna%C5%84', theatre],
  ['2027-06-04', 'Kraków', 'ZORZA', zorza + 'Krak%C3%B3w', festival, '2027-06-05'],
  // Each performance has a distinct issuer page. Programme checked against
  // https://www.eventim.pl/campaign/sanah-letnia-pora on 12 December 2026.
  ['2027-06-05', 'Warszawa', sanah + ' - Błonia ORLEN Narodowego', eventim + '22519842/', concert],
  ['2027-06-07', 'Gdańsk', 'Sting 3.0 Tour - ERGO ARENA Gdańsk/Sopot',
    ticketmaster + 'sting-30-tour-bilety/1047384207', ergo],
  ['2027-06-10', 'Łódź', 'Sting 3.0 Tour', ticketmaster + 'sting-30-tour-bilety/907885954', concert],
  ['2027-06-13', 'Łódź', 'Fall Out Boy – Twilight of the Punks',
    ticketmaster + 'fall-out-boy-twilight-of-the-punks-bilety/2070017526', concert],
  ['2027-06-25', 'Wrocław', 'ZORZA', zorza + 'Wroc%C5%82aw', festival, '2027-06-26'],
  ['2027-06-26', 'Łódź', sanah + ' - Parking pod Atlas Areną', eventim + '22519861/', concert],
  ['2027-06-27', 'Koszalin', sanah + ' - Amfiteatr', eventim + '22523055/', concert],
  ['2027-06-30', 'Gdynia', 'Open’er Festival', 'https://opener.pl/', festival + ' kosakowo', '2027-07-03'],
  ['2027-07-03', 'Poznań', sanah + ' - Polana Harcerza', eventim + '22519843/', concert],
  ['2027-07-04', 'Kraków', sanah + ' - Plener przy TAURON Arenie', eventim + '22519844/', concert],
  ['2027-07-16', 'Poznań', 'ZORZA', zorza + 'Pozna%C5%84', festival, '2027-07-17'],
  ['2027-07-20', 'Kraków', 'Rod Stewart – The Final Encore',
    ticketmaster + 'rod-stewart-the-final-encore-bilety/195924746', concert],
  ['2027-07-21', 'Warszawa', 'Bruno Mars – The Romantic Tour',
    ticketmaster + 'bruno-mars-the-romantic-tour-bilety/187013564', concert],
  ['2027-07-21', 'Sopot', sanah + ' - Opera Leśna', eventim + '22523078/', concert],
  ['2027-07-22', 'Sopot', sanah + ' - Opera Leśna', eventim + '22523566/', concert],
  ['2027-07-30', 'Warszawa', 'ZORZA', zorza + 'Warszawa', festival, '2027-07-31'],
  ['2027-08-13', 'Gdańsk', 'ZORZA', zorza + 'Gda%C5%84sk', festival, '2027-08-14'],
  ['2027-08-15', 'Chorzów', 'Silesia Memoriał Kamili Skolimowskiej',
    'https://www.ebilet.pl/sport/lekkoatletyka/memorial-kamili-skolimowskiej', 'sport lekkoatletyka'],
  ['2027-08-22', 'Katowice', sanah + ' - Strefa Kultury', eventim + '22522802/', concert],
  ['2027-08-27', 'Katowice', 'ZORZA', zorza + 'Katowice', festival, '2027-08-28'],
  ['2027-08-29', 'Wrocław', sanah + ' - Pola Marsowe', eventim + '22522202/', concert],
  ['2027-09-24', 'Gdańsk', 'Jean-Michel Jarre - Oxygene & Beyond Tour, ERGO ARENA Gdańsk/Sopot',
    ticketmaster + '1051161279', ergo],
  ['2027-10-12', 'Poznań', 'Archive - Glass Minds & Not In My Name Tour',
    ticketmaster + 'archive-glass-minds--not-in-my-name-tour-bilety/1562859795', concert + ' sala ziemi mtp'],
  ['2027-10-24', 'Bydgoszcz', 'Dire Straits Legacy',
    ticketmaster + 'dire-straits-legacy-bilety/993212050', concert + ' grupa moderator arena'],
  ['2027-11-13', 'Gdańsk', 'Sobel - Seksmisja Tour, ERGO ARENA Gdańsk/Sopot',
    ticketmaster + 'sobel-seksmisja-trasa-koncertowa-2027-bilety/609281337', ergo],
]

const warsaw = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' })
const dates = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const skip = new Set(['bilet', 'bilety', 'na', 'w', 'we', 'do', 'szukam', 'wydarzenia', 'tickets', 'in', 'events'])

export function savedEventSources({ event, city }: EventQuery): EventSource[] {
  const town = fold(city)
  const towns = cityNames(city)
  const query = fold(event).replace(/\bopen ?era?\b/g, 'opener').replace(/\bopener(\d{4})\b/g, 'opener $1')
  const terms = query.split(' ').filter(term => term && !skip.has(term))
  if ((city.trim() && !town) || (event.trim() && !query)) return []
  if (!town && !terms.length && query !== 'wydarzenia') return []

  const today = warsaw.format(Date.now())
  const sources: EventSource[] = []
  for (const [start, place, name, url, keywords, end = start] of cards) {
    if (end < today || (town && !towns.includes(fold(place)) && !(keywords === ergo && towns.includes('sopot')))) continue
    const title = [name, place, dates.formatRange(new Date(start), new Date(end))].join(' · ')
    const words = new Set(fold([title, ...cityNames(place), keywords].join(' ')).split(' '))
    if (!terms.every(term => words.has(term)) || title.length > eventLimits.title || !isEventUrl(url)) continue
    sources.push({ title, url })
    if (sources.length === eventLimits.sources) break
  }
  return sources
}
