import { t } from './i18n.ts'
import { useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { Headphones } from './headphones/Headphones.tsx'
import { asIndex, colorLabel, models } from './headphones/catalog.ts'
import './preview-stage.css'

type Props = {
  close: () => void
  choose: (name: string) => void
  paused?: boolean
}

// Changing the selection prepares the draft only. The form below owns submission.
export function PreviewStage({ close, choose, paused = false }: Props) {
  const [selected, setSelected] = useState(0)
  const stage = useRef<HTMLElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const options = useRef<HTMLDivElement>(null)
  const model = models[selected]!

  useLayoutEffect(() => {
    // The trigger is below this section. Put the arrow keys to work immediately,
    // without focusing the text field (which would open a phone keyboard).
    const root = stage.current!
    const active = document.activeElement
    if (active instanceof HTMLElement && !root.contains(active)) opener.current = active
    root.querySelector<HTMLElement>('.hp-touch')?.focus({ preventScroll: true })
    const box = root.getBoundingClientRect()
    if (box.top < 8 || box.bottom > window.innerHeight) root.scrollIntoView({ block: 'nearest' })
  }, [])

  function dismiss() {
    const keyboard = document.activeElement?.matches(':focus-visible')
    close()
    opener.current?.focus({ preventScroll: !keyboard })
  }

  function select(index: number) {
    setSelected(index)
    choose(models[index]!.title)
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const next = {
      ArrowLeft: selected - 1, ArrowUp: selected - 1,
      ArrowRight: selected + 1, ArrowDown: selected + 1,
      Home: 0, End: models.length - 1,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    const index = asIndex(next)
    select(index)
    options.current?.querySelectorAll('button')[index]?.focus({ preventScroll: true })
  }

  return (
    <section className="preview-stage" aria-label={t('Wybór słuchawek', 'Choose headphones')} data-model={selected} ref={stage}
      data-paused={paused} onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          dismiss()
        }
      }}>
      <div className="preview-copy">
        <h1 key={model.title}>{model.title}</h1>
        <p><span key={model.color}>{colorLabel(model.color)}</span>{t('Model poglądowy', 'Model preview')}</p>
        <div className="preview-picks" role="radiogroup" aria-label={t('Model do prośby', 'Model for your request')}
          ref={options} onKeyDown={navigate}>
          {models.map((item, index) => (
            <button type="button" key={item.image} title={item.title} role="radio" aria-label={item.title}
              aria-checked={selected === index} tabIndex={selected === index ? 0 : -1}
              onClick={() => select(index)}>
              <img src={'/headphones/' + item.image + '.webp'} loading="lazy" alt="" draggable={false} />
            </button>
          ))}
        </div>
      </div>
      <button type="button" className="preview-close" aria-label={t('Zamknij podgląd słuchawek', 'Close headphone preview')} onClick={dismiss}>
        <X aria-hidden="true" />
      </button>
      <div className="preview-object">
        <Headphones initialModel={selected} onChange={select} paused={paused} />
      </div>
    </section>
  )
}
