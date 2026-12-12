import { strict as assert } from 'node:assert'
import test, { beforeEach } from 'node:test'
import { eventLimits, eventTiming, isEventUrl } from '../../shared/events.ts'
import { savedEventSources } from '../src/eventSources.ts'

beforeEach(t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-12T12:00:00Z') })
})
const search = (event: string, city = '') => savedEventSources({ event, city })

test('Open’er znajduje się pod nazwą organizatora i jej polskimi wariantami', () => {
  for (const event of ["Open'er Festival", 'Opener', 'OPEN ER', 'Open’er 2027', '#OPENER2027', 'bilety na Openera w Gdyni']) {
    const sources = search(event, 'Gdynia')
    assert.equal(sources.length, 1, event)
    assert.equal(sources[0]?.url, 'https://opener.pl/')
    assert.match(sources[0]!.title, /Open’er Festival · Gdynia · 30 cze.*3 lip 2027/)
  }
})

test('wymagane są wszystkie słowa i całe miasto, także przy powtarzanych wydarzeniach', () => {
  const lodz = search('koncert Eric Clapton', '  LODZ  ')
  assert.equal(lodz.length, 1)
  assert.deepEqual(search('clapton w łodzi'), lodz)
  assert.equal(search('Jezioro Labedzie', 'Warszawie').length, 1)
  assert.equal(search('skoki narciarskie', 'Zakopanem').length, 1)
  assert.equal(search('Zorza', 'Gdańsk')[0]?.url, 'https://www.ebilet.pl/muzyka/festiwale/zorza?city=Gda%C5%84sk')
  assert.equal(search('metro', 'Poznan')[0]?.url, 'https://www.ebilet.pl/teatr/musicale/metro-jubileusz?city=Pozna%C5%84')
  assert.equal(search('Zorza', 'Katowice').length, 1)
  for (const city of ['Gdańsk', 'Gdyn', 'Gdynia Warszawa', 'Gdynia2', '!!!']) {
    assert.deepEqual(search('opener', city), [])
  }
  assert.deepEqual(search('Zorza Kraków', 'Poznań'), [])
  assert.deepEqual(search('Eric', 'Łódź Fabryczna'), [])
  assert.deepEqual(search('clap', 'Łódź'), [])
})

test('wyniki odpowiadają kategoriom i nie zastępują odsprzedaży ani nieznanych wydarzeń', () => {
  for (const [event, city, title] of [
    ['Koncerty', 'Wrocław', 'The Rasmus'], ['Teatr', 'Łódź', 'Shen Yun'],
    ['Sport', 'Gliwice', 'WWE'], ['Festiwale', 'Gdynia', 'Open’er'],
  ] as const) {
    const results = search(event, city)
    assert.equal(results.length, city === 'Wrocław' ? 2 : 1)
    assert.ok(results[0]?.title.startsWith(title))
  }
  for (const event of ['opener odsprzedaż', 'Opener 2028', 'Opener wyprzedany', 'FW-101', 'mecz', '!!!']) {
    assert.deepEqual(search(event, 'Gdynia'), [])
  }
  assert.deepEqual(search(''), [])
  assert.deepEqual(search('   '), [])
})

test('w zapisie z 12 grudnia są tylko unikalne, dozwolone strony z datą i miastem', () => {
  const cities = ['Bydgoszcz', 'Chorzów', 'Gdańsk', 'Gdynia', 'Gliwice', 'Katowice', 'Koszalin', 'Kraków',
    'Łódź', 'Poznań', 'Warszawa', 'Wrocław', 'Zakopane']
  const urls = new Set<string>()
  for (const city of cities) {
    const cards = search('wydarzenia', city)
    assert.deepEqual(search('', city), cards)
    assert.ok(cards.length && cards.length <= eventLimits.sources)
    for (const item of cards) {
      assert.deepEqual(Object.keys(item).sort(), ['title', 'url'])
      assert.equal(item.title.split(' · ')[1], city)
      assert.ok(item.title.length <= eventLimits.title && item.title.endsWith('2027'))
      assert.equal(eventTiming(item.title), 'dated', item.title)
      assert.ok(isEventUrl(item.url), item.url)
      assert.ok(!urls.has(item.url))
      urls.add(item.url)
    }
  }
  // Sopot also lists the shared venue with Gdańsk. Łódź has more than five entries.
  for (const city of ['Sopot', 'Łódź']) for (const item of search('sanah', city)) {
    assert.equal(item.title.split(' · ')[1], city)
    assert.equal(eventTiming(item.title), 'dated')
    assert.ok(isEventUrl(item.url))
    assert.ok(!urls.has(item.url))
    urls.add(item.url)
  }
  assert.equal(urls.size, 41)
  assert.equal(search('wydarzenia').length, eventLimits.sources)
  assert.equal(search('ZORZA').length, eventLimits.sources)
})

test('sprawdzone koncerty obejmują konkretne miasta, dwie daty i składy B2B', () => {
  const b2b = search('B2B', 'Warsaw')
  assert.equal(b2b[0]?.url, 'https://ra.co/events/2601490')
  assert.match(b2b[0]!.title, /9 sty 2027/)
  assert.deepEqual(search('B2B', 'Poznań'), [])
  assert.deepEqual(search('Dawid Podsiadło', 'Łódź'), [])
  assert.deepEqual(search('sanah 2026', 'Kraków'), [])
  assert.match(search('sanah', 'Krakowie')[0]!.title, /4 lip 2027/)
  const sopot = search('sanah', 'Sopocie')
  assert.equal(sopot.length, 2)
  assert.notEqual(sopot[0]!.url, sopot[1]!.url)
  assert.deepEqual(sopot, search('sanah', 'Trójmiasto'))
  assert.equal(search('Sting', 'Sopot')[0]?.url, search('Sting', 'Gdańsk')[0]?.url)
  assert.match(search('Sobel', 'Trójmieście')[0]!.title, /13 lis 2027/)
  assert.equal(search('Dire Straits Legacy', 'Bydgoszczy').length, 1)
  assert.equal(search('Archive', 'Poznaniu').length, 1)
})

test('ostatni dzień wydarzenia upływa o północy w Warszawie latem i zimą', t => {
  t.mock.timers.setTime(Date.parse('2027-01-16T22:59:59Z'))
  assert.equal(search('WWE').length, 1)
  t.mock.timers.tick(1000)
  assert.deepEqual(search('WWE'), [])
  assert.equal(search('skoki').length, 1)
  t.mock.timers.setTime(Date.parse('2027-07-03T21:59:59Z'))
  assert.equal(search('Opener').length, 1)
  t.mock.timers.tick(1000)
  assert.deepEqual(search('Opener'), [])
  assert.deepEqual(search('Zorza', 'Kraków'), [])
  assert.equal(search('Zorza', 'Poznań').length, 1)
  t.mock.timers.setTime(Date.parse('2028-01-01T12:00:00Z'))
  assert.deepEqual(search('wydarzenia'), [])
})
