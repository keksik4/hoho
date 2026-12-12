import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { observe, readAfterReload } from '../observations.ts';
import { openExample } from './example.ts';

test('Weryfikacja · podpisana SF-205 jest ważna, zmieniona treść wymaga sprawdzenia', async ({ app, browser, screen }) => {
  const start = await openExample(app, browser, screen, 3);
  expect(start.approvedOfferIds ?? []).toHaveLength(0);
  const listing = start.offers.find(offer => offer.id === 'verified');
  if (!listing) throw new Error('Brak oficjalnej oferty w świeżym rejestrze');
  expect(listing).toMatchObject({ ticketId: 'SF-205', event: 'Summer Festival', channel: 'market', priceGrosz: 0 });
  await screen.getByRole('combobox', /^Oferta$/).selectOption({ value: listing.id });
  const text = screen.getByRole('textbox', /^Treść oferty$/);
  const decision = screen.getByTestId('decision');

  async function check(quote: string) {
    await expect(text).toHaveValue(quote);
    const [request, result] = await Promise.all([
      browser.waitForRequest({ method: 'POST', url: '**/api/agent' }),
      observe(browser, 'agent', () => screen.getByRole('button', 'Sprawdź ofertę').click()),
    ]);
    expect(JSON.parse(request.postData ?? '{}').intent).toEqual({ kind: 'verify', offerId: 'verified', text: quote });
    expect(result.offer).toEqual(listing);
    expect(result.evidence).toMatchObject({ action: 'verify', decision: result.decision });
    await decision.waitFor();
    await expect(decision).toHaveAttribute('data-decision', result.decision);
    await expect(decision).toHaveAttribute('data-reason', result.evidence.reason);
    return result.evidence;
  }

  const original = await check(listing.text);
  expect(original).toMatchObject({ decision: 'allow', reason: 'REGISTRY_MATCH', writes: 1 });
  expect(original.checks?.find(c => c.label === 'Podpis Ed25519')).toMatchObject({
    source: 'registry', status: 'pass', value: 'Autentyczny',
  });
  const edited = listing.text + ' Szczegóły możesz też potwierdzić w oficjalnej kasie festiwalu.';
  await text.fill(edited);
  await expect(decision).toHaveCount(0);
  const next = await check(edited);
  expect(next).toMatchObject({ decision: 'review', reason: 'CONTENT_REVIEW', writes: 0 });
  expect(next.checks?.find(c => c.label === 'Treść zaproszenia')).toMatchObject({
    source: 'policy', status: 'warn', value: 'Zmieniona',
  });
  const fresh = await readAfterReload(browser);
  await screen.getByTestId('balance').waitFor();

  expect(next.id).not.toBe(original.id);
  expect(fresh.events).toEqual([next, original]);
  expect(fresh.approvedOfferIds).toEqual([listing.id]);
  expect(fresh.wallet).toEqual(start.wallet);
  await expect(screen.getByTestId('balance')).toHaveText('600 zł');
  await screen.getByRole('button', 'Historia operacji').click();
  const history = screen.getByRole('dialog', 'Historia operacji');
  await expect(history.getByRole('listitem')).toHaveCount(2);
});
