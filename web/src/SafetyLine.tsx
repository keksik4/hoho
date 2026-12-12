import { isLocalMode } from './analysisMode.ts'
import { AgentConnect } from './AgentConnect.tsx'
import { useState } from 'react'
import { BadgeCheck, ChevronRight, Fingerprint, Layers, LockKeyhole, ShieldCheck, TicketCheck } from 'lucide-react'
import { t } from './i18n.ts'
import { Modal } from './ui.tsx'
import './safety-line.css'

export function SafetyLinks() {
  return <>
    {isLocalMode() ? <b>{t("Tryb lokalny", "Local mode")}</b> : <a className="vendor-link" href="https://www.anthropic.com/" target="_blank" rel="noopener noreferrer">
      <span>{t('Analiza AI', 'Powered by')}</span>
      <img src="/marks/anthropic.svg" alt="" width="17" height="17" />
      <b>Anthropic</b>
    </a>}
    <a className="vendor-link" href="https://e2e.com/" target="_blank" rel="noopener noreferrer">
      <span>{t('Testy z', 'Tested with')}</span>
      <img className="e2e-wordmark" src="/marks/e2e-wordmark.svg" alt="e2e" width="52" height="18" />
    </a>
  </>
}

export function SafetyLine({ inspect }: { inspect: () => void }) {
  const [open, setOpen] = useState(false)
  const rules = [
    { icon: LockKeyhole, title: t('Zgoda na płatność', 'Payment approval'),
      detail: t('Samo zapytanie nie tworzy zamówienia. Dopiero zatwierdzenie ceny zapisuje zakup.',
        'Asking for a quote leaves orders untouched. Approval at the agreed price records the purchase.') },
    { icon: Fingerprint, title: t('Prywatny portfel', 'Wallet privacy'),
      detail: t('Ola otrzymuje wybraną kartę. Pozostałe karty Maxa są dla niej niewidoczne.',
        'Ola receives the selected card. Max’s other cards stay private.') },
    { icon: TicketCheck, title: t('Ważność biletu', 'Ticket validity'),
      detail: t('Liczą się podpis wystawcy, właściciel i wersja w rejestrze. Wiadomość nie przywróci ważności biletu.',
        'The server checks the issuer signature, owner and current version. A message cannot revive an expired ticket.') },
  ]
  return <div className="safety-line start-hint">
    <button className="safety-link" type="button" onClick={() => setOpen(true)} aria-haspopup="dialog">
      <ShieldCheck aria-hidden />{t('Jak dbamy o bezpieczeństwo', 'Safety checks')}<ChevronRight aria-hidden />
    </button>
    <SafetyLinks />
    <AgentConnect />
    {open && <Modal title={t('Jak to działa?', 'Under the hood')} close={() => setOpen(false)}>
      <div className="safety-proof">
        {isLocalMode() ? <p>{t("Tryb lokalny korzysta z katalogu i reguł bez Claude.", "Local mode uses the catalogue and rules without Claude.")}</p> : <p><img src="/marks/claude.svg" width="28" height="28" alt="" />
          {t('Claude analizuje prośbę i sygnały ryzyka. Serwer sprawdza uprawnienia przed każdą zmianą.',
            'Claude analyses requests and flags risks. The server checks permissions before it changes anything.')}</p>}
        <div className="proof-score">
          <a href="https://e2e.com/" target="_blank" rel="noopener noreferrer">
            <img className="e2e-wordmark" src="/marks/e2e-wordmark.svg" width="63" height="22" alt="e2e" />
          </a>
          <span>{t('3 ścieżki i 3 zabezpieczenia', '3 journeys and 3 safeguards')}</span>
        </div>
        <ul>{rules.map(({ icon: Icon, title, detail }) => <li key={title}>
          <Icon aria-hidden /><div><strong>{title}</strong><p>{detail}</p></div>
        </li>)}</ul>
        <div className="proof-status"><BadgeCheck aria-hidden />
          <span>{t('Testy i nagrania e2e', 'Tests and e2e recordings')}</span>
          <a href="https://github.com/keksik4/hoho/tree/evidence" target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
        <button type="button" className="small" onClick={() => { setOpen(false); inspect() }}>
          <Layers aria-hidden />{t('Zobacz pracę agenta', 'Explore the live backend')}
        </button>
      </div>
    </Modal>}
  </div>
}

export function InspectorInvite({ open }: { open: () => void }) {
  return <button className="inside-invite" type="button" onClick={open}>
    {!isLocalMode() && <img alt="" src="/marks/claude.svg" width="22" height="22" />}
    <span>{isLocalMode() ? t('Zobacz kroki asystenta', 'See assistant steps') : t('Zobacz, co sprawdza Claude', 'See what Claude is checking')}</span>
    <ChevronRight aria-hidden />
  </button>
}
