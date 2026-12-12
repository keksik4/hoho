import { eventLimits, isEventUrl, type EventQuery, type EventSource } from '../../shared/events.ts'

const cityForms = {
  Chorzów: 'chorzowie', Gdańsk: 'gdansku', Gdynia: 'gdyni', Gliwice: 'gliwicach',
  Katowice: 'katowicach', Kraków: 'krakowie cracow', Łódź: 'lodzi', Poznań: 'poznaniu',
  Warszawa: 'warszawie warsaw', Wrocław: 'wroclawiu', Zakopane: 'zakopanem',
}
type Card = [start: string, city: keyof typeof cityForms, name: string, url: string, keywords: string, end?: string]

const concert = 'koncert koncerty concert muzyka'
const festival = 'festiwal festiwale festival muzyka'
const theatre = 'teatr spektakl przedstawienie'
const ticketmaster = 'https://www.ticketmaster.pl/event/'
const kupbilecik = 'https://www.kupbilecik.pl/pl/event/'
const metro = 'https://www.ebilet.pl/teatr/musicale/metro-jubileusz?city='
const zorza = 'https://www.ebilet.pl/muzyka/festiwale/zorza?city='

// Public event pages checked on 12 December 2026. A date says nothing about seat availability.
const cards: Card[] = [
  ['2027-01-04', 'Kraków', 'Noworoczna Gala – Koncert Wiedeński',
    kupbilecik + '209203/krakow/noworoczna-gala-koncert-wiedenski', concert],
  ['2027-01-15', 'Zakopane', 'Puchar Świata w skokach narciarskich',
    'https://www.ebilet.pl/sport/pozostale/skoki-narciarskie', 'sport skoki narciarskie', '2027-01-17'],
  ['2027-01-16', 'Gliwice', 'WWE Royal Road to Rumble Supershow',
    ticketmaster + 'wwe-royal-road-to-rumble-supershow-bilety/2000201172', 'sport wrestling'],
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
  ['2027-06-10', 'Łódź', 'Sting 3.0 Tour', ticketmaster + 'sting-30-tour-bilety/907885954', concert],
  ['2027-06-13', 'Łódź', 'Fall Out Boy – Twilight of the Punks',
    ticketmaster + 'fall-out-boy-twilight-of-the-punks-bilety/2070017526', concert],
  ['2027-06-25', 'Wrocław', 'ZORZA', zorza + 'Wroc%C5%82aw', festival, '2027-06-26'],
  ['2027-06-30', 'Gdynia', 'Open’er Festival', 'https://opener.pl/', festival + ' kosakowo', '2027-07-03'],
  ['2027-07-16', 'Poznań', 'ZORZA', zorza + 'Pozna%C5%84', festival, '2027-07-17'],
  ['2027-07-20', 'Kraków', 'Rod Stewart – The Final Encore',
    ticketmaster + 'rod-stewart-the-final-encore-bilety/195924746', concert],
  ['2027-07-21', 'Warszawa', 'Bruno Mars – The Romantic Tour',
    ticketmaster + 'bruno-mars-the-romantic-tour-bilety/187013564', concert],
  ['2027-07-30', 'Warszawa', 'ZORZA', zorza + 'Warszawa', festival, '2027-07-31'],
  ['2027-08-13', 'Gdańsk', 'ZORZA', zorza + 'Gda%C5%84sk', festival, '2027-08-14'],
  ['2027-08-15', 'Chorzów', 'Silesia Memoriał Kamili Skolimowskiej',
    'https://www.ebilet.pl/sport/lekkoatletyka/memorial-kamili-skolimowskiej', 'sport lekkoatletyka'],
  ['2027-08-27', 'Katowice', 'ZORZA', zorza + 'Katowice', festival, '2027-08-28'],
]

const warsaw = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' })
const dates = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const fold = (text: string) => text.toLowerCase().replaceAll('ł', 'l').normalize('NFD')
  .replace(/[\p{M}’'‘]/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim()
const skip = new Set(['bilet', 'bilety', 'na', 'w', 'we', 'do', 'szukam', 'wydarzenia'])

export function savedEventSources({ event, city }: EventQuery): EventSource[] {
  const town = fold(city)
  const query = fold(event).replace(/\bopen ?era?\b/g, 'opener').replace(/\bopener(\d{4})\b/g, 'opener $1')
  const terms = query.split(' ').filter(term => term && !skip.has(term))
  if ((city.trim() && !town) || (event.trim() && !query)) return []
  if (!town && !terms.length && query !== 'wydarzenia') return []

  const today = warsaw.format(Date.now())
  const sources: EventSource[] = []
  for (const [start, place, name, url, keywords, end = start] of cards) {
    if (end < today || (town && town !== fold(place) && !cityForms[place].split(' ').includes(town))) continue
    const title = [name, place, dates.formatRange(new Date(start), new Date(end))].join(' · ')
    const words = new Set(fold([title, cityForms[place], keywords].join(' ')).split(' '))
    if (!terms.every(term => words.has(term)) || title.length > eventLimits.title || !isEventUrl(url)) continue
    sources.push({ title, url })
    if (sources.length === eventLimits.sources) break
  }
  return sources
}
