import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Plus, X } from 'lucide-react'
import { findRecipient, isRecipient, recipientNames, type Recipient } from '../../shared/recipients.ts'
import { t } from './i18n.ts'
import './recipient-picker.css'

type Sender = 'max' | 'ola'
type Props = {
  sender: Sender
  recipient: Recipient
  onChoose: (id: Recipient) => void
  disabled: boolean
}

const keyFor = (sender: Sender) => 'shohop.recipients.v1.' + sender

export function clearRecipients() {
  for (const sender of ['max', 'ola'] as const) {
    try { sessionStorage.removeItem(keyFor(sender)) } catch { /* Storage is optional. */ }
  }
}

function contacts(sender: Sender): Recipient[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(keyFor(sender)) ?? '[]')
    if (Array.isArray(saved)) return saved.filter(isRecipient).filter(id => id !== sender)
  } catch { /* Ignore unavailable storage and malformed records. */ }
  return []
}

function Identity({ id }: { id: Recipient }) {
  return <>
    <span className="rp-avatar" aria-hidden data-person={id}>{recipientNames[id][0]}</span>
    <span className="rp-name"><b>{recipientNames[id]}</b><small>@{id}</small></span>
  </>
}

function Picker({ sender, recipient, onChoose, disabled }: Props) {
  const [added, setAdded] = useState(() => contacts(sender))
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const id = useId()
  const initial: Recipient = sender === 'max' ? 'ola' : 'max'
  const people = [...new Set([initial, ...added, recipient])].filter(person => person !== sender)
  const match = findRecipient(value)
  const valid = match && match !== sender ? match : undefined
  const known = valid && people.includes(valid)

  useLayoutEffect(() => {
    const node = dialog.current
    if (!node || !open) return
    const opener = trigger.current
    node.showModal()
    field.current?.focus()
    return () => {
      node.close()
      opener?.focus({ preventScroll: true })
    }
  }, [open])

  function add() {
    if (!valid || disabled) return
    if (!known) {
      const next = [...added, valid]
      setAdded(next)
      try { sessionStorage.setItem(keyFor(sender), JSON.stringify(next)) } catch { /* Keep it in memory. */ }
    }
    setOpen(false)
    onChoose(valid)
  }

  return <div className="rp-picker" role="group" aria-label={t('Odbiorca karty', 'Gift card recipient')}>
    {people.map(person =>
      <button key={person} type="button" className="rp-person" disabled={disabled}
        aria-pressed={recipient === person} onClick={() => { if (recipient !== person) onChoose(person) }}>
        <Identity id={person} />{recipient === person && <Check aria-hidden />}
      </button>)}
    <button className="rp-add" type="button" aria-haspopup="dialog" ref={trigger} disabled={disabled}
      onClick={() => { setValue(''); setOpen(true) }}>
      <Plus aria-hidden />{t('Dodaj odbiorcę', 'Add recipient')}
    </button>
    {open && createPortal(
      <dialog ref={dialog} className="rp-dialog" aria-labelledby={id + '-title'}
        onKeyDown={event => event.stopPropagation()}
        onCancel={event => { event.preventDefault(); setOpen(false) }}
        onClick={event => {
          event.stopPropagation()
          if (event.target !== event.currentTarget) return
          const box = event.currentTarget.getBoundingClientRect()
          if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) setOpen(false)
        }}>
        <div className="rp-head">
          <h2 id={id + '-title'}>{t('Dodaj odbiorcę', 'Add recipient')}</h2>
          <button type="button" aria-label={t('Zamknij', 'Close')} onClick={() => setOpen(false)}><X aria-hidden /></button>
        </div>
        <form onSubmit={event => { event.preventDefault(); event.stopPropagation(); add() }}>
          <label htmlFor={id}>{t('Nazwa użytkownika', 'Username')}</label>
          <input ref={field} id={id} type="text" placeholder={t('@nazwa', '@username')} autoComplete="off" autoCapitalize="none"
            spellCheck={false} aria-describedby={id + '-status'} aria-invalid={Boolean(value.trim() && !valid)}
            value={value} onChange={event => setValue(event.target.value)} />
          <div className="rp-status" id={id + '-status'} role="status" aria-atomic="true">
            {valid ? <><Identity id={valid} /><Check aria-hidden /></>
              : !value.trim() ? t('Wpisz np. @maja lub @kuba.', 'Try @maja or @kuba.')
              : match === sender ? t('Nie możesz wysłać karty do siebie.', 'You can’t send yourself a card.')
              : t('Nie znaleziono konta. Sprawdź nazwę.', 'Account not found. Check the username.')}
          </div>
          <button className="rp-confirm" type="submit" disabled={!valid || disabled}>
            {known ? t('Wybierz', 'Select') : t('Dodaj i wybierz', 'Add & select')}
          </button>
        </form>
      </dialog>, document.body)}
  </div>
}

export function RecipientPicker(props: Props) {
  return <Picker key={props.sender} {...props} />
}
