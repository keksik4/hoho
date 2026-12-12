import { useState } from 'react'
import { Backpack, X } from 'lucide-react'
import { t } from './i18n.ts'
import './gift-guide.css'

const key = 'shohop.gift-guide.v1'
export function useGiftGuide() {
  const [active, setActive] = useState(() => {
    try { return localStorage.getItem(key) !== 'seen' } catch { return true }
  })
  function close() {
    setActive(false)
    try { localStorage.setItem(key, 'seen') } catch { /* Optional on private browsers. */ }
  }
  return { active, close, restart: () => setActive(true) }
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
      t('Dotknij zdjęcia, żeby obejrzeć produkt. Wybór nie kończy zakupu.',
        'Tap a photo for a closer look. Choosing an item won’t place an order.')],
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
