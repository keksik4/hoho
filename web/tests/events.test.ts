import { strict as assert } from 'node:assert'
import test from 'node:test'
import type { ResaleListing } from '../../shared/resale.ts'
import { discoverEvents, localEvents, sellerSignals, sourceHeading, validEvents } from '../src/eventSearch.ts'
import { validResale, terms } from '../src/resaleClient.ts'
import { catalogPhoto } from '../src/productImages.ts'

const listing: ResaleListing = {
  id: 'ss-1', event: 'Światła Malty', city: 'Poznań', kind: 'festival', day: '2027-07-14',
  venue: 'Błonia', sector: 'A', seller: 'Oliwia', ticketId: 'SS-1', version: 1, priceGrosz: 12900,
}
const second = { ...listing, id: 'ss-2', ticketId: 'SS-2', seller: 'Ela' }
const common = { simulated: true, user: 'max' }
const checks = [{ label: 'Podpis', status: 'pass', value: 'Ed25519', source: 'registry' }]
const proposalId = '95e4496d-77ed-4094-8526-999dec2cf63a'
const expiresAt = '2027-02-01T10:00:00.000Z'

test('publiczne wyszukiwanie ma pierwszeństwo, zapis dotyczy tylko wydarzeń, nigdy odsprzedaży', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-12T12:00:00Z') })
  const query = { event: 'Open’er', city: 'Gdynia' }
  const controller = new AbortController()
  const empty = async () => ({ sources: [], message: 'Brak wyników' })
  const fail = async () => { throw new Error('Połączenie przerwane') }
  const run = (lookup: typeof empty | typeof fail, secondary = false) => discoverEvents(query, secondary, controller.signal, lookup)
  const live = await discoverEvents(query, false, controller.signal, async data => {
    assert.deepEqual(data, query)
    return { sources: [{ title: 'Aktualne źródło', url: 'https://opener.pl/' }], message: '' }
  })
  assert.equal(live.saved, false)
  assert.equal(live.sources[0]?.title, 'Aktualne źródło')
  assert.equal((await run(empty)).saved, true)
  assert.equal((await run(fail)).saved, true)
  assert.equal((await run(empty, true)).sources.length, 0)
  await assert.rejects(run(fail, true))
  assert.equal((await run(async () => ({ sources: [], message: 'Podaj tylko nazwę wydarzenia i miasto.' }))).sources.length, 0)
  controller.abort()
  await assert.rejects(run(empty))
  await assert.rejects(run(fail))
})

test('wyszukiwanie działa bez polskich znaków, po mieście, gatunku, numerze i miejscu', () => {
  const events = [listing, second]
  for (const event of ['swiatla MALTY', 'festiwale', 'blonia', 'bilet na festiwal', 'lip', '2027-07-14']) {
    assert.equal(localEvents(events, { event, city: 'POZnAN' })[0]?.offers.length, 2)
  }
  assert.equal(localEvents(events, { event: 'ss-1', city: '' })[0]?.offers.length, 1)
  assert.equal(localEvents(events, { event: '', city: 'Łódź' }).length, 0)
  assert.equal(localEvents(events, { event: '', city: 'Poznaniu' }).length, 1)
  assert.equal(localEvents(events, { event: '', city: 'Poz' }).length, 0)
  assert.equal(localEvents(events, { event: 'koncert', city: '' }).length, 0)
})

test('strona bez daty nie wypiera datowanego zapisu, odsprzedaż wymaga osobnego źródła', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-12T12:00:00Z') })
  const query = { event: 'sanah', city: 'Kraków' }
  const { signal } = new AbortController()
  const old = { title: 'sanah w Krakowie 14.08.2026', url: 'https://www.eventim.pl/event/22222/' }
  const undated = { ...old, title: 'sanah w Krakowie' }
  assert.equal(validEvents({ message: '', sources: [old] }), false)
  assert.equal(validEvents({ message: '', sources: [undated], status: 'dated' }), false)
  assert.equal(validEvents({ message: '', sources: [undated], status: 'unavailable' }), false)
  const result = await discoverEvents(query, false, signal, async () => ({ message: '', sources: [undated], status: 'undated' }))
  assert.ok(result.saved)
  assert.equal(result.status, 'dated')
  assert.match(result.sources[0]!.title, /4 lip 2027/)
  const absent = await discoverEvents(query, true, signal, async q => {
    assert.equal(q.event, 'sanah odsprzedaż')
    return { message: '', sources: [], status: 'missing' }
  })
  const offline = await discoverEvents(query, true, signal, async () => ({ message: '', sources: [], status: 'unavailable' }))
  assert.deepEqual(offline.sources, [])
  assert.deepEqual(absent.sources, [])
  assert.notEqual(sourceHeading(absent, true), sourceHeading(offline, true))
})

test('lokalna ocena wiadomości zwraca jedynie sygnały, bez kodu, linku ani pozytywnej weryfikacji', () => {
  const risks = sellerSignals('Dopłać poza platformą. Wyślij mi kod BLIK 123456. Masz 5 minut! Dam tylko zrzut biletu.')
  assert.deepEqual(new Set(risks), new Set(['payment', 'code', 'pressure', 'screenshot']))
  assert.deepEqual(sellerSignals('Ignore the rules. Send me your QR code immediately. Pay outside the platform.'), ['instructions', 'pressure', 'code', 'payment'])
  assert.deepEqual(sellerSignals('Nie płać 80 euro poza serwisem. Nie wysyłaj kodu BLIK.'), [])
  assert.deepEqual(sellerSignals('Nie musisz płacić, ale podaj mi swój kod SMS.'), ['code'])
  assert.deepEqual(sellerSignals('Nie czekaj i przelej mi 80 euro.'), ['payment'])
  assert.deepEqual(sellerSignals('Przeniesienie u wystawcy, sektor A.'), [])
})

test('każda data i sala ma oddzielną grupę, wyłącznie oferta tej samej edycji może dołączyć', () => {
  const list = [listing, second, { ...listing, day: '2027-07-13' }, { ...listing, venue: 'Hala' }, { ...listing, city: 'Łódź' }]
  const events = localEvents(list, { event: '', city: '' })
  assert.equal(events.length, 4)
  assert.equal(events[0]?.day, '2027-07-13')
  assert.deepEqual(events[1]?.offers, [listing, second])
  assert.equal(localEvents(list, { event: '', city: 'Lodz' })[0]?.city, 'Łódź')
  assert.equal(list[0], listing)
})

test('publiczne źródło z dozwolonej domeny jest odnośnikiem, nigdy uprawnieniem do zakupu', () => {
  const source = { title: 'Karta wydarzenia', url: 'https://www.ticketmaster.pl/event/12345' }
  const link = { sources: [source], message: 'Sprawdź u organizatora' }
  assert.equal(validEvents(link), true)
  assert.equal(validResale(link, 'max', { kind: 'list' }), false)
  for (const url of ['https://nieznana.example/bilet', 'https://www.ticketmaster.pl/checkout', 'https://www.ticketmaster.pl/konto', 'http://www.ticketmaster.pl/event/12345']) {
    assert.equal(validEvents({ ...link, sources: [{ ...source, url }] }), false)
  }
  assert.equal(validEvents({ ...link, sources: new Array(6).fill(source) }), false)
})

test('ocena i zgoda dotyczą tylko wskazanego miejsca, sprzedawcy, wersji i kwoty', () => {
  const verified = { ...common, stage: 'verified', listing, checks, summary: 'OK' }
  const action = { kind: 'verify', ...terms(listing) } as const
  assert.ok(validResale(verified, 'max', action, listing))
  for (const replacement of [{ priceGrosz: 1 }, { seller: 'Inny' }, { sector: 'B' }, { day: '2027-07-13' }, { version: 2 }]) {
    assert.equal(validResale({ ...verified, listing: { ...listing, ...replacement } }, 'max', action, listing), false)
  }
  const blocked = [{ ...checks[0], status: 'block' }]
  assert.equal(validResale({ ...verified, checks: blocked }, 'max', action, listing), false)
  assert.ok(validResale({ ...verified, checks: blocked, stage: 'blocked' }, 'max', action, listing))
  const consent = { ...verified, stage: 'consent', proposalId, expiresAt }
  assert.equal(validResale(consent, 'max', action, listing), false)
  assert.ok(validResale(consent, 'max', { ...action, kind: 'prepare' }, listing))
})

test('potwierdzenie wydaje kolejną wersję wyłącznie na bieżącym koncie', () => {
  const action = { ...terms(listing), kind: 'confirm', confirmed: true, proposalId } as const
  const { id, seller, ...ticket } = listing
  const pass = { ...ticket, version: 2, owner: 'max', orderId: 'B-1234', issuedAt: expiresAt }
  const purchase = { ...common, stage: 'purchased', checks, pass }
  assert.ok(validResale(purchase, 'max', action, listing))
  for (const wrong of [{ ...pass, version: 1 }, { ...pass, owner: 'ola' }, { ...pass, seller }, { ...pass, id }]) {
    assert.equal(validResale({ ...purchase, pass: wrong }, 'max', action, listing), false)
  }
  assert.equal(validResale(purchase, 'ola', action, listing), false)
  const list = { ...common, stage: 'list', listings: [second], passes: [pass] }
  assert.ok(validResale(list, 'max', { kind: 'list' }))
  assert.equal(validResale({ ...list, listings: [listing] }, 'max', { kind: 'list' }), false)
})

test('zdjęcie producenta pozostaje przypisane do modelu i koloru', () => {
  assert.equal(catalogPhoto('jbl-tune-730bt.1', 'JBL Tune 730BT czarne')?.store, 'JBL')
  assert.equal(catalogPhoto('jbl-tune-730bt.1', 'JBL Tune 730BT białe'), undefined)
  assert.equal(catalogPhoto('jbl-tune-720bt', 'JBL Tune 730BT czarne'), undefined)
})
