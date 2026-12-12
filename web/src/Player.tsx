import { useEffect, useRef, useState } from 'react'
import { Captions, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import type { DialogueLine } from '../../shared/contract.ts'
import { caption, isDialogue } from './dialogue.ts'
import { Modal } from './ui.tsx'
import './player.css'

const speakers = { fan: 'Fanka', guide: 'Przewodnik' }
type Playback = 'start' | 'playing' | 'paused' | 'finished' | 'failed'

export function Player() {
  const [lines, setLines] = useState<DialogueLine[]>([])
  const [index, setIndex] = useState(0)
  const [position, setPosition] = useState(0)
  const [state, setState] = useState<Playback>('start')
  const [muted, setMuted] = useState(false)
  const [transcript, setTranscript] = useState(false)
  const [version, setVersion] = useState(0)
  const audio = useRef<HTMLAudioElement>(null)
  const generation = useRef(0)
  const playing = state === 'playing'
  const line = lines[index]
  const cue = line && caption(line, position)

  useEffect(() => {
    const controller = new AbortController()
    const player = audio.current!
    const onVisibility = () => {
      if (document.hidden && !player.paused) {
        player.pause()
        setState('paused')
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    async function read() {
      try {
        const response = await fetch('/dialogue/manifest.json', { signal: controller.signal, cache: 'no-store' })
        const data: unknown = await response.json()
        if (!response.ok || !isDialogue(data)) throw new Error()
        if (!controller.signal.aborted) {
          setLines(data.lines)
          setState('start')
        }
      } catch {
        if (!controller.signal.aborted) setState('failed')
      }
    }
    void read()
    return () => {
      generation.current++
      controller.abort()
      document.removeEventListener('visibilitychange', onVisibility)
      player.pause()
      player.removeAttribute('src')
      player.load()
    }
  }, [version])

  // Caption time is read from the media position, never a simulated clock.
  useEffect(() => {
    if (!playing) return
    let frame = 0
    const tick = () => {
      if (audio.current) setPosition(Math.floor(audio.current.currentTime * 40) * 25)
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [playing, index])

  function play(next: number, resume = false) {
    const player = audio.current
    const entry = lines[next]
    if (!player || !entry) return
    const token = ++generation.current
    if (!resume) {
      player.src = entry.audio
      setPosition(0)
      setIndex(next)
    }
    player.muted = muted
    setState('playing')
    player.play().catch(() => {
      if (generation.current === token) setState('failed')
    })
  }
  function toggle() {
    if (playing) {
      generation.current++
      audio.current?.pause()
      setState('paused')
    } else if (state === 'paused') play(index, true)
    else play(0)
  }
  function advance() {
    if (!playing) return
    if (index + 1 < lines.length) play(index + 1)
    else setState('finished')
  }
  const action = playing ? 'Pauza' : state === 'paused' ? 'Wznów rozmowę' : 'Odtwórz rozmowę'
  const ratio = (state === 'finished' ? lines.length : index + Math.min(1, position / (line?.durationMs || 1))) / (lines.length || 1)
  return (
    <section className="radio" aria-label="Rozmowa demonstracyjna" data-playing={playing} data-speaker={line?.speaker}>
      <audio ref={audio} preload="none" onEnded={advance} onError={() => {
        if (audio.current?.hasAttribute('src')) setState('failed')
      }} />
      <div className="row radio-title">
        <b>Rozmowa demonstracyjna · głosy <a href="https://elevenlabs.io" target="_blank" rel="noreferrer">ElevenLabs</a></b>
        <span>DE / PL</span>
      </div>
      {line && cue && (
        <>
          <div className="speech">
            <div className="portrait" aria-hidden>
              {line.speaker === 'fan' ? (
                <svg viewBox="0 0 56 56" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path fill="#94394a" d="M7 39V24Q7 6 27 6T49 24V45Q29 58 7 39Z" />
                  <path fill="#ffbf8b" d="M13 25Q27 22 32 13Q35 21 43 23V32Q43 46 28 46T13 32Z"/>
                  <path d="M22 28v3m13-3v3m-10 5q3 4 7 0" fill="none"/>
                  <path d="M6 26Q8 4 27 4T50 26" fill="none" strokeWidth="4" />
                  <rect x="3" y="24" width="9" height="14" rx="4" fill="white" />
                  <rect x="44" y="24" width="9" height="14" rx="4" fill="white" />
                </svg>
              ) : <img alt="" src="/ticket.svg" />}
            </div>
            <div>
              <span className="speaker">{speakers[line.speaker]} · {index + 1}/{lines.length}</span>
              <div aria-live="polite" aria-atomic="true" key={cue.de} className="captions">
                <p lang="de">{cue.de}</p>
                <p lang="pl">{cue.pl}</p>
              </div>
            </div>
          </div>
          <div className="radio-bar">
            <button type="button" className="play" aria-label={action} onClick={toggle}>
              {playing ? <Pause /> : <Play />}
            </button>
            <div className="waveform" aria-hidden>
              {Array.from({ length: 44 }, (_, i) =>
                <i key={i} style={{ height: (20 + Math.abs(Math.sin(i*3.59)*Math.cos(i*.72))*75) + '%', animationDelay: i*-.09+'s' }}
                  data-elapsed={i/44 < ratio} />)}
            </div>
            <button type="button" className="icon" data-tip="Powtórz rozmowę" aria-label="Powtórz rozmowę" onClick={() => play(0)}><RotateCcw /></button>
            <button type="button" className="icon" aria-label={muted ? 'Włącz dźwięk' : 'Wycisz'} data-tip={muted ? 'Włącz dźwięk' : 'Wycisz'}
              onClick={() => { if (audio.current) audio.current.muted = !muted; setMuted(!muted) }}>
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button type="button" className="icon" data-tip="Tekst rozmowy" aria-label="Tekst rozmowy" onClick={() => {
              if (playing) toggle()
              setTranscript(true)
            }}><Captions /></button>
          </div>
          {state === 'finished' && <p className="radio-note" role="status">Nagranie zakończone. Sprawdź bieżący tekst oferty.</p>}
        </>
      )}
      {state === 'failed' && (line
        ? <p className="radio-note" role="alert">Dźwięk jest niedostępny. Otwórz tekst rozmowy lub spróbuj ponownie.</p>
        : <div className="radio-note" role="alert">Nie udało się wczytać rozmowy.
            <button type="button" className="small" onClick={() => setVersion(v => v + 1)}>Wczytaj nagranie</button>
          </div>)}
      {transcript && (
        <Modal title="Tekst rozmowy" close={() => setTranscript(false)}>
          <ol className="transcript">
            {lines.map(item => (
              <li key={item.id}>
                <strong>{speakers[item.speaker]}</strong>
                <p lang="de">{item.de}</p>
                <p lang="pl">{item.pl}</p>
              </li>
            ))}
          </ol>
          <p>Rozmowa demonstracyjna · DE / PL · Głosy syntetyczne ElevenLabs</p>
        </Modal>
      )}
    </section>
  )
}
