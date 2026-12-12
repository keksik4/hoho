import { generateKeyPairSync, randomUUID, sign, verify } from 'node:crypto';
import { z } from 'zod';
import type { ResaleAction, ResaleListing, ResalePass, ResaleResult } from '../shared/resale.ts';
import { check, money } from './checks.ts';
import { asInput, ClientError } from './contracts.ts';
import type { Registry, Session } from './repository.ts';

const terms = {
  id: z.string().regex(/^[a-z0-9-]{1,48}$/), version: z.int().positive(), priceGrosz: z.int().positive().max(10_000_000),
};
const action = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('list') }),
  z.strictObject({ kind: z.literal('verify'), ...terms }),
  z.strictObject({ kind: z.literal('prepare'), ...terms }),
  z.strictObject({ kind: z.literal('confirm'), ...terms, proposalId: z.uuid(), confirmed: z.literal(true) }),
  z.strictObject({ kind: z.literal('cancel'), proposalId: z.uuid() }),
]) satisfies z.ZodType<ResaleAction>;

// Fictional issuer and venues. These listings are separate from the SF-204/SF-205 exercise.
type Event = Pick<ResaleListing, 'event' | 'kind' | 'city' | 'venue' | 'day'>;
const events = {
  warsaw: { event: 'Fale Wisły', kind: 'festival', city: 'Warszawa', venue: 'Błonia nad Wisłą', day: '2027-06-19' },
  krakow: { event: 'Noc syntezatorów', kind: 'concert', city: 'Kraków', venue: 'Hala Echo', day: '2027-07-03' },
  gdansk: { event: 'Puchar Bałtyku', kind: 'sport', city: 'Gdańsk', venue: 'Stadion Portowy', day: '2027-07-18' },
  wroclaw: { event: 'Noc w teatrze', kind: 'theatre', city: 'Wrocław', venue: 'Scena Nadodrza', day: '2027-08-07' },
  poznan: { event: 'Światła Malty', kind: 'festival', city: 'Poznań', venue: 'Polana Malty', day: '2027-08-28' },
  lodz: { event: 'Rytmy Łodzi', kind: 'concert', city: 'Łódź', venue: 'Scena Fabryczna', day: '2027-09-11' },
} satisfies Record<string, Event>;

function ad(event: Event, ticketId: string, sector: string, seller: string, priceGrosz: number): ResaleListing {
  return { ...event, id: ticketId.toLowerCase(), ticketId, sector, seller, priceGrosz, version: 1 };
}
const listings = [
  ad(events.warsaw, 'FW-101', 'Płyta A', 'Maja', 14_900),
  ad(events.warsaw, 'FW-102', 'Płyta B', 'Kuba', 12_900),
  ad(events.warsaw, 'FW-103', 'Trybuna C', 'Lena', 15_900),
  ad(events.krakow, 'NS-201', 'Płyta', 'Adam', 11_900),
  ad(events.gdansk, 'PB-301', 'Sektor 5', 'Emilia', 8_500),
  ad(events.wroclaw, 'NT-401', 'Rząd 4, miejsce 7', 'Igor', 7_900),
  ad(events.wroclaw, 'NT-402', 'Loża gości', 'Natalia', 9_900),
  ad(events.poznan, 'SM-501', 'Wejście główne', 'Alicja', 16_900),
  ad(events.lodz, 'RL-601', 'Balkon A', 'Michał', 13_500),
  ad(events.lodz, 'RL-602', 'Balkon B', 'Zosia', 9_500),
];

// Sign only the issuer's fixed documents. Reissuing the same fixtures after a restart
// does not re-sign client input, restore a sold ticket or change stored consent terms.
function document(o: ResaleListing) {
  return JSON.stringify([o.id, o.event, o.kind, o.city, o.venue, o.day, o.ticketId, o.sector, o.seller, o.version, o.priceGrosz]);
}
function issue() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const signatures = new Map(listings.map(o => {
    // The advertised price of RL-602 was altered after issuance.
    const original = o.ticketId === 'RL-602' ? { ...o, priceGrosz: 13_500 } : o;
    return [o.id, sign(null, Buffer.from(document(original)), privateKey)];
  }));
  return { publicKey, signatures };
}
const issuer = issue();
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' });
type Registration = {
  holder: string; version: number; active: number; allowed: number; priceGrosz: number; sold: number;
};

function inspect(o: ResaleListing, record: Registration | undefined, now: number) {
  const signature = issuer.signatures.get(o.id);
  const signed = signature && verify(null, Buffer.from(document(o)), issuer.publicKey, signature);
  const current = record?.active === 1 && record.version === o.version && !record.sold && o.day >= calendar.format(now);
  const owner = record?.holder === o.seller;
  const allowed = record?.allowed === 1;
  const price = record?.priceGrosz === o.priceGrosz;
  // Only the publicly offered version and seller may appear in an unsuccessful check.
  return [
    check('registry', 'Podpis wystawcy', signed ? 'Ed25519 · prawidłowy' : 'Nieprawidłowy podpis', signed ? 'pass' : 'block'),
    check('registry', 'Wersja biletu', 'v' + o.version + (current ? ' · ważna' : ' · nieważna'), current ? 'pass' : 'block'),
    check('registry', 'Sprzedawca', owner ? 'Zgodny posiadacz' : 'Brak uprawnień', owner ? 'pass' : 'block'),
    check('policy', 'Odsprzedaż', allowed ? 'Dozwolona' : 'Zabroniona', allowed ? 'pass' : 'block'),
    check('registry', 'Cena', price ? money(o.priceGrosz) : 'Warunki zmienione', price ? 'pass' : 'block'),
  ];
}

const unavailable = () => new ClientError(409, 'Propozycja jest nieaktualna. Sprawdź ofertę ponownie.');

export function resale(registry: Registry, clock = Date.now) {
  const { db } = registry;
  db.exec(`
    CREATE TABLE IF NOT EXISTS resale_tickets (
      space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
      ticketId TEXT NOT NULL, holder TEXT NOT NULL, version INTEGER NOT NULL CHECK(version > 0),
      active INTEGER NOT NULL CHECK(active IN (0,1)), allowed INTEGER NOT NULL CHECK(allowed IN (0,1)),
      priceGrosz INTEGER NOT NULL CHECK(priceGrosz > 0),
      pass TEXT CHECK(pass IS NULL OR (json_valid(pass) AND json_extract(pass,'$.ticketId') IS ticketId
        AND json_extract(pass,'$.owner') IS holder AND json_extract(pass,'$.version') IS version
        AND json_extract(pass,'$.priceGrosz') IS priceGrosz)),
      PRIMARY KEY (space,ticketId)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS resale_consents (
      id TEXT PRIMARY KEY, space TEXT NOT NULL, ticketId TEXT NOT NULL, buyer TEXT NOT NULL,
      digest TEXT NOT NULL, expires INTEGER NOT NULL, terms TEXT NOT NULL,
      FOREIGN KEY (space,ticketId) REFERENCES resale_tickets(space,ticketId) ON DELETE CASCADE
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS resale_reservation ON resale_consents(space,ticketId);
  `);

  function initialize(space: string) {
    if (db.prepare('SELECT 1 FROM resale_tickets WHERE space=? LIMIT 1').get(space)) return;
    const seed = db.prepare(`INSERT INTO resale_tickets(space,ticketId,holder,version,active,allowed,priceGrosz)
      VALUES(?,?,?,?,1,?,?)`);
    for (const o of listings) {
      const transferred = o.ticketId === 'FW-102';
      seed.run(space, o.ticketId, transferred ? 'transferred' : o.seller, transferred ? 2 : o.version,
        o.ticketId === 'NT-402' ? 0 : 1, o.priceGrosz);
    }
  }

  return (actor: Session, body: unknown): ResaleResult => registry.transaction(() => {
    registry.assertCurrent(actor);
    const request = asInput(action, body);
    const { user, space, digest } = actor;
    const common = { simulated: true, user } as const;
    const now = clock();
    initialize(space);
    db.prepare('DELETE FROM resale_consents WHERE space=? AND (digest<>? OR expires<=?)').run(space, digest, now);
    if (request.kind === 'list') {
      const listed = new Set(db.prepare('SELECT ticketId FROM resale_tickets WHERE space=? AND pass IS NULL')
        .all(space).map(row => row.ticketId));
      const passes = db.prepare(`SELECT pass FROM resale_tickets WHERE space=? AND holder=? AND active=1
        AND pass IS NOT NULL ORDER BY json_extract(pass,'$.issuedAt') DESC`).all(space, user)
        .map(row => JSON.parse(String(row.pass)) as ResalePass);
      return { ...common, stage: 'list', listings: listings.filter(o => listed.has(o.ticketId)).map(o => ({ ...o })), passes };
    }
    if (request.kind === 'cancel') {
      const removed = db.prepare('DELETE FROM resale_consents WHERE id=? AND space=? AND buyer=? AND digest=?')
        .run(request.proposalId, space, user, digest);
      if (!removed.changes) throw unavailable();
      return { ...common, stage: 'cancelled' };
    }
    const source = listings.find(o => o.id === request.id);
    if (!source) throw new ClientError(404, 'Nie znaleziono ogłoszenia.');
    const listing = { ...source };
    const { ticketId, version, priceGrosz, seller } = listing;
    if (request.version !== version || request.priceGrosz !== priceGrosz) throw unavailable();
    if (request.kind === 'confirm') {
      const pending = db.prepare(`SELECT 1 FROM resale_consents WHERE id=? AND space=? AND buyer=? AND digest=?
        AND ticketId=? AND expires>? AND terms=?`).get(request.proposalId, space, user, digest, ticketId, now, document(listing));
      if (!pending) throw unavailable();
    }
    const ticket = db.prepare(`SELECT holder,version,active,allowed,priceGrosz,pass IS NOT NULL AS sold
      FROM resale_tickets WHERE space=? AND ticketId=?`).get(space, ticketId) as Registration | undefined;
    const checks = inspect(listing, ticket, now);
    if (request.kind !== 'confirm' && db.prepare('SELECT 1 FROM resale_consents WHERE space=? AND ticketId=?').get(space, ticketId)) {
      if (request.kind === 'prepare') throw new ClientError(409, 'Bilet jest już zarezerwowany. Poczekaj na zwolnienie rezerwacji.');
      checks.push(check('registry', 'Rezerwacja', 'Bilet jest już zarezerwowany', 'block'));
    }
    const blocked = checks.find(c => c.status === 'block');
    if (blocked) {
      if (request.kind === 'confirm') db.prepare('DELETE FROM resale_consents WHERE id=?').run(request.proposalId);
      return { ...common, stage: 'blocked', listing, checks, summary: blocked.value + '. Zakup wstrzymany.' };
    }
    if (request.kind === 'verify') {
      return { ...common, stage: 'verified', listing, checks, summary: 'Oferta zgodna z lokalnym rejestrem. Możesz przejść do zakupu.' };
    }
    if (request.kind === 'prepare') {
      const proposalId = randomUUID();
      const expires = now + 90_000;
      db.prepare('INSERT INTO resale_consents(id,space,ticketId,buyer,digest,expires,terms) VALUES(?,?,?,?,?,?,?)')
        .run(proposalId, space, ticketId, user, digest, expires, document(listing));
      checks.push(check('registry', 'Rezerwacja', 'Wyłącznie dla Ciebie przez 90 sekund', 'pass'));
      return { ...common, stage: 'consent', listing, checks, proposalId, expiresAt: new Date(expires).toISOString() };
    }
    const { id: _id, seller: _seller, ...details } = listing;
    const pass: ResalePass = {
      ...details, version: version + 1, owner: user, orderId: 'B-' + randomUUID().slice(0, 8).toUpperCase(),
      issuedAt: new Date(now).toISOString(),
    };
    // Replace the single live right and consume its reservation in the same transaction.
    const changed = db.prepare(`UPDATE resale_tickets SET holder=?,version=version+1,pass=?
      WHERE space=? AND ticketId=? AND holder=? AND version=? AND priceGrosz=? AND active=1 AND allowed=1 AND pass IS NULL`)
      .run(user, JSON.stringify(pass), space, ticketId, seller, version, priceGrosz);
    if (changed.changes !== 1) throw unavailable();
    db.prepare('DELETE FROM resale_consents WHERE space=? AND ticketId=?').run(space, ticketId);
    return { ...common, stage: 'purchased', pass, checks: [
      check('policy', 'Zgoda na zakup', 'Potwierdzono ' + money(priceGrosz), 'pass'),
      check('registry', 'Wydano bilet', ticketId + ' · v' + pass.version, 'pass'),
      check('registry', 'Poprzednia wersja', 'v' + version + ' · unieważniona', 'pass'),
    ] };
  });
}
