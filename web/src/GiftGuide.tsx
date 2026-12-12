import { useLayoutEffect, useRef, useState } from 'react'
import { Backpack, ChevronLeft, ChevronRight, List, X } from 'lucide-react'
import { Modal } from './ui.tsx'
import { t } from './i18n.ts'
import './gift-guide.css'

const key = 'shohop.gift-guide.v1'
export function useGiftGuide() {
  const [course, setCourse] = useState<'menu' | { chapter: number; step: number }>()
  const [active, setActive] = useState(() => {
    try { return localStorage.getItem(key) !== 'seen' } catch { return true }
  })
  function close() {
    setActive(false)
    try { localStorage.setItem(key, 'seen') } catch { /* Optional on private browsers. */ }
  }
  function openIndex() {
    close()
    setCourse('menu')
  }
  return { active, close, course, setCourse, openIndex, restart: () => { setCourse(undefined); setActive(true) } }
}

export type Guide = ReturnType<typeof useGiftGuide>
type Step = 'person' | 'product' | 'search' | 'compare' | 'payment'

export function GiftGuide({ step, close, fill }: { step: Step; close: () => void; fill: () => void }) {
  const labels = {
    person: [1, t('Zacznij od „Dla kogo?”', 'Start with “Who for?”'),
      t('Wybierz np. tatę. Poszukamy dla niego plecaka.', 'Pick Dad, for example. Let’s find him a backpack.')],
    product: [2, t('Masz pomysł?', 'Got an idea?'),
      t('Wpisz produkt lub wypróbuj plecak.', 'Type a product or try a backpack.')],
    search: [3, t('Wybierz „Szukaj”', 'Select “Search”'),
      t('Porównam ceny, dostawę i dostępne zniżki.', 'I’ll compare prices, shipping and savings.')],
    compare: [4, t('Wybierz ofertę', 'Pick an offer'),
      t('Porównaj cenę i dostawę. Kliknij „Wybierz”, aby sprawdzić szczegóły przed zakupem.',
        'Compare price and delivery. Select an offer to check the details before buying.')],
    payment: [5, t('Sprawdź kwotę', 'Check the total'),
      t('Wybierz metodę. Dopiero osobne potwierdzenie zapisze zamówienie testowe.',
        'Pick a method. Only your final approval saves a test order.')],
  } as const
  const [n, title, detail] = labels[step]
  const skip = step === 'payment' ? t('Zakończ samouczek', 'Finish guide') : t('Pomiń samouczek', 'Skip guide')
  return <aside className="gift-coach" data-step={step} aria-label={t('Samouczek', 'Gift guide')}>
    <span className="gift-coach-count" aria-hidden>{n}/5</span>
    <div role="status" aria-atomic="true"><strong>{title}</strong><span>{detail}</span></div>
    {step === 'product' && <button className="gift-coach-fill" type="button" onClick={fill}>
      <Backpack aria-hidden />{t('Plecak', 'Backpack')}
    </button>}
    <button className="gift-coach-close" type="button" onClick={close} title={skip} aria-label={skip}><X aria-hidden /></button>
  </aside>
}

type Tip = { target: string; title: string; text: string }
const tip = (target: string, title: string, text: string): Tip => ({ target, title, text })
const tab = (name: string) => '.journey button[aria-label="' + name + '"]'

function chapters() {
  const assistant = tab(t('Asystent', 'Assistant'))
  const home = tip(assistant, t('Otwórz Asystenta', 'Open Assistant'),
    t('Jeśli masz wyniki, wybierz „Zmień prośbę”. Zachowaj lub zmień treść.', 'If results are open, select “Edit request”. Keep or change your text.'))
  const query = tip('.query-field textarea, #gift-product', t('Opisz, czego szukasz', 'Describe your needs'),
    t('Wpisz np. „Plecak na laptopa do 200 zł”. Pomiń nazwisko i adres. Przy wybranej osobie limit ustawiasz osobno.',
      'Try “Laptop backpack under 200 PLN”. Omit names and addresses. For a selected person, set a separate budget.'))
  const search = tip('.request-actions .action', t('Uruchom wyszukiwanie', 'Start the search'),
    t('Wybierz „Szukaj” i poczekaj na wyniki. Możesz zmienić prośbę. Wyszukiwanie nie składa zamówienia.',
      'Select “Search” and wait for results. Edit your request if needed. No order is placed.'))
  const cards = tip('.cards-shortcut', t('Karty i kody', 'Cards and codes'),
    t('Sprawdź, do którego sklepu należy karta, ile jest warta i jakie kody są dostępne. Używaj tylko przykładów.',
      'Check the store, card value and available codes. Use sample cards only.'))
  return [
    { name: t('Odbiorcy i zainteresowania', 'People and interests'), steps: [home,
      tip('.family-plus', t('Dla kogo?', 'Who for?'),
        t('Wybierz jedną lub kilka osób. Ołówkiem zmienisz profil. Możesz też dodać własną osobę, wiek i zainteresowania.',
          'Select one or more people. Edit profiles with the pencil or add a person, age and interests.')),
      tip('.people-limit, .family-plus', t('Budżet na osobę', 'Budget per person'),
        t('Po wyborze ustaw limit dla każdej osoby. Wpisz produkt lub zostaw puste pole, żeby dostać pomysły.',
          'Set a per-person limit. Enter a product or leave it blank for suggestions.')),
      search] },
    { name: t('Własna prośba i filtry', 'Your request and filters'), steps: [home, query,
      tip('.filter-button, .people-limit', t('Zawęź wybór', 'Narrow your search'),
        t('Przy zwykłym wyszukiwaniu otwórz filtry i zatwierdź je przyciskiem „Gotowe”. W trybie prezentów użyj limitu na osobę.',
          'Open filters and select “Done” for a regular search. For gifts, use the per-person budget.')), search] },
    { name: t('Źródła i wiarygodność', 'Sources and trust'), steps: [
      tip('.catalog-sources, .request-actions .action', t('Skąd pochodzą oferty?', 'Where do offers come from?'),
        t('Po wyszukaniu otwórz „Szczegóły” pod wynikami. Zobacz liczbę ofert przed filtrem ceny i sprzedawców na platformach.',
          'After searching, open “Details” below results for offer counts before the price filter and marketplace sellers.')),
      tip('.offer-screening', t('Sprawdź sprzedawcę', 'Check the seller'),
        t('Otwórz oznaczenie przy ofercie. Porównaj domenę, cenę i datę odczytu. Gwiazdki oceniają produkt, nie sprzedawcę.',
          'Open the offer badge. Compare the domain, price and date. Stars rate the product, not the seller.')),
      tip('.peek', t('Zobacz, co sprawdził asystent', 'Inspect the checks'),
        t('Włącz widok wewnętrzny. Sprawdź źródła, ograniczenia i wyniki kontroli. Wróć tym samym przyciskiem.',
          'Open the inside view for sources, constraints and checks. Use the same button to return.'))] },
    { name: t('Karta, płatność i paragon', 'Card, payment and receipt'), steps: [cards,
      tip('.catalog-choose, .request-actions .action', t('Porównaj koszty', 'Compare costs'),
        t('Po wyszukaniu wybierz ofertę. Porównaj ceny z dostawą i ewentualny rabat. Wybór nie potwierdza zakupu.',
          'Pick a result and compare shipping and discounts. Choosing an item does not confirm a purchase.')),
      tip('.payment, .offer-list', t('Wybierz metodę', 'Choose a method'),
        t('Jeśli sklep pasuje, możesz użyć karty podarunkowej. Pozostałą kwotę rozliczysz symulowanym BLIK, Visa lub Mastercard.',
          'A matching gift card can cover all or part of the cost. Use simulated BLIK, Visa or Mastercard for the rest.')),
      tip('.payment-summary, .consent', t('Decyzja należy do Ciebie', 'You decide'),
        t('Sprawdź sklep, kwotę i metodę. Dopiero „Potwierdź zakup” zapisuje testowe zamówienie. Możesz anulować.',
          'Check store, amount and method. Only “Confirm purchase” saves the test order. You can cancel.')),
      tip('.purchase-receipt, .cards-shortcut', t('Znajdź paragon', 'Find the receipt'),
        t('Po zakupie otwórz zielone potwierdzenie. Później znajdziesz zapis w historii w „Kartach i kodach”.',
          'Open the green confirmation after checkout. The receipt stays in the history under “Cards & codes”.'))] },
    { name: t('Przekazanie karty', 'Sending a gift card'), steps: [
      tip(tab(t('Podaruj', 'Send a gift')), t('Otwórz „Podaruj”', 'Open “Send a gift”'),
        t('Wybierz własną kartę. Sprawdź sklep i kwotę przed wybraniem odbiorcy.',
          'Choose one of your own cards. Check its store and value before selecting a recipient.')),
      tip('.rp-add, .gift-recipient-row', t('Znajdź odbiorcę', 'Find a recipient'),
        t('Dodaj osobę po identyfikatorze, np. @maja. Sprawdź imię i wybierz osobę z listy.',
          'Add a recipient by handle, such as @maja. Check the name and select the person.')),
      tip('.request-actions .action, .consent', t('Zweryfikuj dane', 'Review the details'),
        t('Sprawdź kartę i odbiorcę w podsumowaniu. Dopiero osobne potwierdzenie przekazuje kartę. Możesz anulować.',
          'Check the card and recipient in the summary. Only a separate confirmation transfers the card. You can cancel.'))] },
    { name: t('Bilety i odsprzedaż', 'Tickets and resale'), steps: [
      tip(tab(t('Bilety', 'Tickets')), t('Otwórz „Bilety”', 'Open “Tickets”'),
        t('Wyszukaj artystę lub wydarzenie w wybranym mieście w Polsce.', 'Look for an artist or event in a Polish city.')),
      tip('.events-form input', t('Sprawdź termin', 'Check dates'),
        t('Wpisz np. Open’er Festival i Gdynię. Potwierdź dostępność u organizatora. Brak wyniku nie wyklucza koncertu.',
          'Try Open’er Festival in Gdynia. Confirm availability with the organiser. Missing results do not rule out an event.')),
      tip('.resale-filter, .resale-view', t('Zweryfikuj odsprzedaż', 'Review resale risks'),
        t('Sprawdź wiadomość od sprzedawcy bez danych osobowych. Link do koncertu ani zrzut biletu nie potwierdza prawa wstępu.',
          'Check the seller message without personal data. An event link or a ticket screenshot cannot prove admission.'))] },
    { name: t('Przykłady i bezpieczeństwo', 'Demos and safety'), steps: [
      tip('.safety-link, .peek', t('Poznaj zasady', 'Read the safeguards'),
        t('Sprawdź, jak działają zgoda i ochrona danych. W podglądzie możesz prześledzić decyzje asystenta.',
          'Review consent and data protection. Inspect the assistant’s decisions in the inside view.')),
      tip('.examples-link', t('Wybierz przykład', 'Pick a demo'),
        t('Otwórz pokaz zakupów, negocjacji lub weryfikacji biletu z rozmową. Pokazy korzystają z odrębnej symulacji.',
          'Choose shopping, negotiation or a ticket check with a recorded call. Demos run in a separate simulation.'))] },
    { name: t('MCP i własny czat', 'MCP and your chat'), steps: [home,
      tip('.connect-agent', t('Połącz z agentem', 'Connect your agent'),
        t('Wybierz swój czat, przeczytaj instrukcję i kliknij „Uruchom test”. Sprawdzisz ryzyko w przykładowej ofercie.',
          'Choose your chat client, read the instructions and run the test to check a sample offer.')),
      tip('.connect-agent', t('Tylko odczyt', 'Read only'),
        t('MCP porównuje prezenty, wyszukuje wydarzenia i sprawdza ofertę. Nie ma dostępu do kart ani płatności.',
          'MCP compares gifts, finds events and checks offers. It cannot access cards or payments.'))] },
    { name: t('Język i ustawienia', 'Language and settings'), steps: [
      tip('.signature .language-toggle, .tools-toggle', t('Zmień język', 'Switch language'),
        t('Wybierz EN lub PL. Na małym ekranie zajrzyj do menu z trzema kropkami.', 'Choose EN or PL. On smaller screens, check the three-dot menu.')),
      tip('.season-toggle', t('Zmień wygląd', 'Change the theme'),
        t('Śnieżynka przełącza widok świąteczny i klasyczny.', 'The snowflake switches between winter and classic themes.')),
      tip('.tools-toggle', t('Dopasuj wyniki', 'Personalise results'),
        t('W menu wybierz „Ustawienia”. Zmień zainteresowania lub uwzględnij produkty używane i odnowione. Tutaj też wrócisz do przewodnika.',
          'Open settings to change interests or include used and refurbished items. Return to this guide from the same menu.')),
      tip('.tools-toggle', t('Sprawdź połączenie z Claude', 'Check your Claude connection'),
        t('Wybierz „Ustawienia”, a potem „Połączenia”. W demo możesz tu wpisać własny klucz API albo zostać przy lokalnym katalogu.',
          'Open Settings, then Connections. In the demo you can enter your API key or keep using the local catalogue.'))] },
  ]
}

// The tour follows controls that already exist in the active view. It never clicks
// the target, enters data, submits a form or accepts a proposal for the user.
function Cue({ tip, index, total, menu, back, next, close }: {
  tip: Tip; index: number; total: number; menu: () => void; back: () => void; next: () => void; close: () => void
}) {
  const cue = useRef<HTMLElement>(null)
  const [missing, setMissing] = useState(false)
  useLayoutEffect(() => {
    const box = cue.current!
    let target: HTMLElement | undefined
    function position() {
      if (!target) return
      const rect = target.getBoundingClientRect()
      const top = rect.top + rect.height / 2 > window.innerHeight / 2
      box.dataset.edge = top ? 'top' : 'bottom'
    }
    function refresh() {
      const match = tip.target.split(', ').map(selector =>
        [...document.querySelectorAll<HTMLElement>(selector)].find(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
      ).find(Boolean)
      setMissing(!match)
      if (target === match) return
      target?.removeAttribute('data-tour-target')
      target = match
      if (target) {
        target.setAttribute('data-tour-target', '')
        const rect = target.getBoundingClientRect()
        if (rect.top < 70 || rect.bottom > innerHeight - 12) target.scrollIntoView({ block: 'center', behavior: 'instant' })
        position()
      }
    }
    refresh()
    const watch = new MutationObserver(refresh)
    watch.observe(document.querySelector('.app') ?? document.body, { childList: true, subtree: true })
    window.addEventListener('scroll', position, true)
    window.addEventListener('resize', refresh)
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !document.querySelector('dialog[open], :popover-open')) close()
    }
    window.addEventListener('keydown', escape)
    return () => {
      watch.disconnect()
      target?.removeAttribute('data-tour-target')
      window.removeEventListener('scroll', position, true)
      window.removeEventListener('resize', refresh)
      window.removeEventListener('keydown', escape)
    }
  }, [tip.target, close])
  return <aside className="tour-cue" ref={cue} aria-label={t('Przewodnik', 'Guide')}>
    <div className="tour-handle">
      <button type="button" onClick={menu}><List />{t('Rozdziały', 'Chapters')}</button>
      <span>{index + 1} / {total}</span>
      <button type="button" onClick={close} aria-label={t('Zakończ przewodnik', 'End guide')}><X /></button>
    </div>
    <div role="status" aria-atomic="true">
      <strong>{tip.title}</strong>
      <p>{tip.text}</p>
      {missing && <small>{t('Ten element pojawi się po wykonaniu wcześniejszych kroków.', 'This control appears after the previous steps.')}</small>}
    </div>
    <div className="tour-actions">
      <button type="button" onClick={index ? back : menu}><ChevronLeft />{t('Wstecz', 'Back')}</button>
      <button type="button" onClick={next}>{index + 1 === total ? t('Zakończ rozdział', 'Finish chapter') : t('Dalej', 'Next')}<ChevronRight /></button>
    </div>
  </aside>
}

export function FullGuide({ guide, onQuickStart }: { guide: Guide; onQuickStart?: () => void }) {
  const { course, setCourse, openIndex } = guide
  const close = useRef(() => setCourse(undefined)).current
  if (!course) return null
  const list = chapters()
  if (course === 'menu') return <Modal title={t('Samouczek sHoHop', 'sHoHop guide')} close={close}>
    <div className="tour-index">
      <p>{t('Wybierz temat. Podświetlimy przyciski, a Ty zdecydujesz, co kliknąć.',
        'Choose a topic. We highlight the controls. You decide what to click.')}</p>
      <button className="tour-quick" type="button" onClick={() => { onQuickStart?.(); guide.restart() }}>
        <Backpack />{t('Szybki zakup w 5 krokach', 'Quick purchase in 5 steps')}<ChevronRight />
      </button>
      {list.map(({ name }, chapter) => <button type="button" key={name} onClick={() => setCourse({ chapter, step: 0 })}>
        <span>{chapter + 1}</span>{name}<ChevronRight />
      </button>)}
      <button className="tour-skip" type="button" onClick={close}>{t('Pomiń samouczek', 'Skip guide')}</button>
    </div>
  </Modal>
  const { chapter, step } = course
  const section = list[chapter]!
  return <Cue tip={section.steps[step]!} index={step} total={section.steps.length} menu={openIndex} close={close}
    back={() => setCourse({ chapter, step: step - 1 })}
    next={() => step + 1 === section.steps.length ? openIndex() : setCourse({ chapter, step: step + 1 })} />
}
