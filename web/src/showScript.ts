import type { Stop } from './logic.ts'
import { createShowCursor } from './showCursor.ts'

type Controls = {
  story: Stop
  root: HTMLElement
  signal: AbortSignal
  paused: () => boolean
  caption: (text: string) => void
  message: string
  type: (value: string) => void
  budget: (value: string) => void
}

// The choreography names controls, never API results. The view publishes a control only
// after a valid response. There is no fallback to another offer, DOM position or price.
export async function playShow({ story, root, signal, paused, caption, message, type, budget }: Controls) {
  const pointer = createShowCursor(root, signal, paused)
  const show = (name: string) => '[data-show="' + name + '"]'
  function current() {
    signal.throwIfAborted()
    if (!root.isConnected) throw new DOMException('Pokaz zatrzymany', 'AbortError')
  }
  async function until(selector: string) {
    for (let step = 0; step < 720; step++) {
      await pointer.wait(step ? 75 : 0)
      current()
      const element = root.querySelector<HTMLElement>(selector)
      if (element && !element.matches(':disabled, [aria-disabled=true]') && element.getClientRects().length) return element
    }
    throw new Error('Zbyt długo czekam na wynik. Pokaz zatrzymany.')
  }
  async function click(selector: string, text: string, read = 1350) {
    const target = await until(selector)
    caption(text)
    await pointer.wait(read * .77)
    await pointer.tap(target)
    current()
    if (paused() || document.hidden || !root.contains(target) || !target.matches(selector) ||
        target.matches(':disabled, [aria-disabled=true]')) throw new Error('Zmieniły się warunki próby.')
    target.click()
  }
  try {
    const [person, name] = story === 'buy' ? ['dad', 'taty'] : story === 'transfer' ? ['ola', 'Oli'] : ['mom', 'mamy']
    await click('.show-query .family-plus', 'Wybieram osobę', 390)
    await click('.family-dialog .family-actor[data-person="' + person + '"]', 'Szukam prezentu dla ' + name, 940)
    await click('.family-dialog .family-primary', 'Sprawdzam zainteresowania', 1740)
    const field = await until('.show-query[data-person="' + person + '"] textarea')
    if (!(field instanceof HTMLTextAreaElement)) throw new Error('Brakuje pola wyszukiwania.')
    caption(story === 'verify' ? 'Wyszukuję wydarzenie' : 'Wpisuję pytanie')
    await pointer.tap(field)
    await pointer.type(field, message, type)
    if (story === 'verify') await click(show('resale'), 'Wyszukuję wydarzenie', 420)
    await click('.show-query .action', 'Szukam', 650)
    if (story === 'verify') {
      await click(show('call'), 'Pytam o zgodę na telefon', 1900)
      caption('Rozmawiam ze sprzedawcą')
      await click(show('check-seller'), 'Sprawdzam ofertę od Leo', 450)
      // On phones the open timeline may push the verdict below the fold.
      // Bring the decision into view before allowing time to read it.
      await pointer.move(await until(show('watch')))
      await click(show('watch'), 'Odrzucam ofertę od Leo', 2200)
      const amount = await until(show('budget'))
      if (!(amount instanceof HTMLInputElement)) throw new Error('Brakuje pola wyszukiwania.')
      caption('Ustawiam limit ceny')
      await pointer.tap(amount)
      await pointer.type(amount, '230', budget)
      await click(show('subscribe'), 'Włączam codzienne monitorowanie', 1750)
    } else {
      if (story === 'buy') await click(show('idea'), 'Przeglądam propozycje dla taty', 2700)
      await click(show('choose'), story === 'buy' ? 'Sprawdzam cenę i warunki' : 'Szukam ofert z drugiej ręki', 3100)
      if (story === 'buy') {
        await click('.consent .use-credit input:not(:checked)', 'Wybieram kartę podarunkową', 2600)
        await click('.consent .use-credit:has(:checked) + .small', 'Sprawdzam, ile zostanie na karcie')
        await click('.consent[data-payment="gift"] .authorize', 'Potwierdzam zakup', 2900)
      } else {
        await click(show('olx'), 'Otwieram ogłoszenie OLX', 2100)
        await click(show('negotiate'), 'Zaczynam negocjacje', 1700)
        await click(show('offer-250'), 'Wysyłam pierwszą propozycję')
        await click(show('offer-280'), 'Odpowiadam w granicach limitu', 1700)
        await click(show('blocked'), 'Blokuję dopłatę poza serwisem', 3600)
        await click(show('replacement'), 'Wybieram nowy sprzęt w Media Expert', 2500)
        await click(show('apply-gift'), 'Proponuję użycie karty podarunkowej', 2450)
        await click(show('visa'), 'Wybieram kartę Visa')
      }
    }
    if (story !== 'buy') await click(show('authorize'), story === 'transfer'
      ? 'Potwierdzam zakup' : 'Potwierdzam monitorowanie', 2450)
    const receipt = await until(show('completed'))
    caption(story === 'verify' ? 'Sprawdzam dostępność raz dziennie' : 'Zamówienie zapisane')
    await pointer.move(receipt)
    await pointer.wait(750)
  } finally { pointer.destroy() }
}
