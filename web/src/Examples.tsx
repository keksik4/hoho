import { Gift, Headphones, Play, Speaker, Ticket } from 'lucide-react'
import { t } from './i18n.ts'
import type { Stop } from './logic.ts'

type Props = { gift: () => void; start: (step: Stop) => void; canStart: boolean }

export function Examples({ start, gift, canStart }: Props) {
  const cards = [
    { type: 'buy', icon: Headphones, title: t('Słuchawki dla taty', 'Headphones for Dad'),
      caption: t('JBL Tune 730BT · karta podarunkowa', 'JBL Tune 730BT · gift card') },
    { type: 'transfer', icon: Speaker, title: t('Głośnik dla Oli', 'A speaker for Ola'),
      caption: t('JBL Flip 7 · negocjacje i dopłata', 'JBL Flip 7 · bargaining and hidden fees') },
    { type: 'verify', icon: Ticket, title: t('Bilet dla mamy', 'A ticket for Mum'),
      caption: t('Summer Festival · wiadomość głosowa', 'Summer Festival · voice message') },
  ] as const
  return (
    <section className="examples" aria-label={t('Przykłady', 'Demos')}>
      {cards.map(({ type, icon: Icon, title, caption }, i) => (
        <button type="button" className={'example-choice ' + type} key={type} onClick={() => start(type)}
          disabled={!canStart} aria-label={t('Przykład ', 'Demo ') + (i + 1)}
          aria-keyshortcuts={'Alt+' + (i + 1)} aria-describedby={'deck-' + type}>
          <span className={'example ' + type}>
            <span className="example-icon"><Icon aria-hidden /></span>
            <span className="example-copy" id={'deck-' + type}>
              <span>{t('Przykład', 'Demo')} {i + 1}</span>
              <strong>{title}</strong>
              <span>{caption}</span>
            </span>
          </span>
          <span className="show" aria-hidden><Play /><kbd>Alt+{i + 1}</kbd></span>
        </button>
      ))}
      <button className="plain example-gift" type="button" disabled={!canStart} onClick={gift}>
        <Gift aria-hidden />{t('Prezent dla Oli', 'Send Ola a gift card')} <Play aria-hidden />
      </button>
      <p className="show-info">{t('Kursor poprowadzi pokaz aż do testowego zamówienia. Możesz go zatrzymać w każdej chwili.',
        'Follow the cursor to a simulated order. Pause or stop at any point.')}</p>
    </section>
  )
}
