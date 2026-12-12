import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Captions, Headphones, Pause, Play, RotateCcw, ShieldCheck, Volume2, VolumeX } from 'lucide-react'
import type { DialogueLine } from '../../shared/shop.ts'
import recorded from '../public/dialogue/manifest.json'
import { Guide } from './art/People.tsx'
import { caption, isDialogue } from './dialogue.ts'
import { polishLines, polishRecording, type Caller } from './polishDialogue.ts'
import { language, t } from './i18n.ts'
import { Modal } from './ui.tsx'
import './player.css'

const speakerName = (person: DialogueLine['speaker']) => person === 'fan' ? t('Fanka', 'Fan') : t('Przewodnik', 'Guide')

// Match the exact words in the audio. Reordered or unfamiliar cues must not
// receive a translation meant for a different part of the recording.
const english = new Map<string, string>([
  ['Ich habe ein Ticket für achtzig Euro gefunden.', 'I found a ticket for 80 euros.'],
  ['Der Verkäufer will, dass ich sofort per Überweisung zahle.', 'The seller wants a bank transfer right away.'],
  ['Ist das sicher?', 'Is that safe?'],
  ['Warte mit der Überweisung.', 'Hold off on the transfer.'],
  ['Wie will er dir das Ticket schicken?', 'How will he send you the ticket?'],
  ['Er schickt mir nur einen Screenshot.', 'He’ll just send me a screenshot.'],
  ['Reicht das am Eingang?', 'Will that get me in?'],
  ['Ein Bild kann veraltet sein.', 'An image can be out of date.'],
  ['Ich prüfe die Version und ob er das Ticket noch übertragen darf.', 'I’ll check the version and whether he can still transfer the ticket.'],
])
for (const line of recorded.lines) {
  if (line.cues.every(cue => english.has(cue.de)) && line.cues.map(cue => cue.de).join(' ') === line.de) {
    english.set(line.de, line.cues.map(cue => english.get(cue.de)).join(' '))
  }
}

function Subtitles({ line }: { line: Pick<DialogueLine, 'de' | 'pl'> }) {
  const translation = language() === 'en' && english.get(line.de)
  return <p lang={translation ? 'en' : 'pl'}>{translation || line.pl}</p>
}

type Playback = 'start' | 'playing' | 'paused' | 'finished' | 'failed'
type Guided = { paused: boolean; onDone: () => void; onCue?: (index: number) => void }
type PlayerProps = { autoplay?: boolean; onQuestion?: () => void; guided?: Guided }

export function Player({ autoplay = false, onQuestion, guided }: PlayerProps) {
  return guided ? <GuidedPlayer {...guided} onQuestion={onQuestion} />
    : <ManualPlayer autoplay={autoplay} onQuestion={onQuestion} />
}

// Keep a copy of the exact subtitles in the show bundle. Playback doesn't
// depend on a second network request, even if the recording is unavailable.
const clips = polishLines.map((line, i, lines) => {
  const start = lines.slice(0, i).reduce((sum, item) => sum + item.durationMs, 0)
  return { ...line, index: i, start, end: start + line.durationMs }
})
const duration = clips.at(-1)!.end
const questionTime = clips.find(clip => clip.id === 'leo-2')!.end

export function Leo() {
  return <svg viewBox="0 0 64 64" stroke="#382534" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
    <path d="M5 67Q6 48 32 48Q58 48 59 67Z" fill="#ad3243" />
    <path d="M16 33C7 29 7 44 17 42Q21 55 32 55Q46 55 48 42C57 44 58 29 48 33V14H16Z" fill="#efb383" />
    <path d="M15 34C8 24 11 15 16 13Q14 2 28 8Q46-1 48 15Q57 16 49 34L44 24Q35 24 26 17Q24 24 18 24Z" fill="#61383a" />
    <path d="M16 38Q21 44 25 43Q32 37 39 43Q45 44 48 38Q48 56 32 56T16 38Z" fill="#61383a" />
    <path d="M21 29L27 28M37 28L43 29M24 33V36M40 33V36" fill="none" strokeWidth="3" />
    <path d="M29 46Q32 47 35 46" fill="none" stroke="#fff9ee" />
  </svg>
}

const Voice = memo(function Voice({ person, name, active }: { person: Caller; name: string; active: boolean }) {
  return <span className="radio-voice" data-voice={person} data-active={active}>
    <span className="radio-face" aria-hidden="true">
      {person === 'leo' ? <Leo />
        : <svg viewBox="-106 -137 202 202"><Guide /></svg>}
    </span>
    <span>{name}</span>
    <span className="radio-meter" aria-hidden="true"><i /><i /><i /></span>
  </span>
})

function GuidedPlayer({ paused, onDone, onQuestion, onCue }: Guided & Pick<PlayerProps, 'onQuestion'>) {
  const audio = useRef<HTMLAudioElement>(null)
  const clock = useRef(0)
  const sent = useRef({ cue: -1, question: false, done: false })
  const [time, setTime] = useState(0)
  const [source, setSource] = useState<'recording' | 'text'>(polishRecording ? 'recording' : 'text')
  const [hidden, setHidden] = useState(document.hidden)
  const clip = clips.findLast(entry => entry.start <= time)!
  const cueIndex = clip.index
  const finished = time >= duration
  const playing = !paused && !hidden && !finished

  useLayoutEffect(() => {
    const player = audio.current!
    const visibility = () => {
      if (document.hidden) player.pause()
      setHidden(document.hidden)
    }
    document.addEventListener('visibilitychange', visibility)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      player.pause()
      player.removeAttribute('src')
      player.load()
    }
  }, [])

  useLayoutEffect(() => {
    if (!playing) return
    const player = audio.current!
    let frame = 0
    let stopped = false
    let last = performance.now()
    const useSubtitles = () => {
      if (stopped || document.hidden) return
      player.pause()
      setSource('text')
    }
    function tick() {
      if (stopped || document.hidden) return
      const now = performance.now()
      const before = clock.current
      const sample = source === 'text' ? before + now - last : player.ended ? clip.end : clip.start + player.currentTime * 1000
      if (sample > before) {
        clock.current = Math.min(sample, source === 'text' ? duration : clip.end)
        last = now
      } else if (source === 'recording' && now - last > 1600) {
        clock.current = Math.min(before + now - last, duration)
        useSubtitles()
      }
      const ms = clock.current
      if (ms >= clip.end || Math.floor(ms / 100) !== Math.floor(before / 100)) setTime(ms)
      if (ms < clip.end) frame = requestAnimationFrame(tick)
    }
    if (source === 'recording') {
      player.addEventListener('error', useSubtitles)
      if (player.getAttribute('src') !== clip.audio) player.src = clip.audio
      try { void player.play().catch(useSubtitles) } catch { useSubtitles() }
    }
    frame = requestAnimationFrame(tick)
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      player.removeEventListener('error', useSubtitles)
      player.pause()
    }
  }, [clip, playing, source])

  useEffect(() => {
    if (paused || hidden || document.hidden) return
    if (onCue && cueIndex > sent.current.cue) {
      sent.current.cue = cueIndex
      onCue(cueIndex)
    }
    if (time >= questionTime && !sent.current.question && onQuestion) {
      sent.current.question = true
      onQuestion()
    }
    if (finished && !sent.current.done) {
      sent.current.done = true
      onDone()
    }
  }, [time, paused, hidden, finished, onQuestion, onDone, onCue, cueIndex])

  return <section className="radio guided-radio" aria-label={t('Rozmowa o bilecie', 'Ticket conversation')} data-speaker={clip.speaker}
    data-playing={playing} data-silent={source === 'text'} data-source={source} data-finished={finished}>
    <audio ref={audio} preload="none" />
    <div className="radio-duet">
      <Voice person="guide" name="sHoHop" active={clip.speaker === 'guide'} />
      <Voice person="leo" name="Leo" active={clip.speaker === 'leo'} />
    </div>
    <div role="status" aria-atomic="true" className="radio-lines">
      <div key={clip.id} className="captions">
        <span className="sr-only">{clip.speaker === 'guide' ? 'sHoHop' : 'Leo'}</span>
        <p lang="pl">{clip.pl}</p>
        {language() === 'en' && <p lang="en">{clip.en}</p>}
      </div>
    </div>
    <div className="radio-foot">
      <span>{source === 'text' ? t('Napisy', 'Subtitles') : t('Rozmowa', 'Call')}</span>
      <span className="radio-progress" role="progressbar" aria-label={t('Postęp rozmowy', 'Conversation progress')} aria-valuenow={Math.round(100 * time / duration)}>
        {clips.map(line => <span key={line.id} style={{ flex: line.durationMs }}>
          <i style={{ transform: 'scaleX(' + Math.max(0, Math.min(1, (time - line.start) / line.durationMs)) + ')' }} />
        </span>)}
      </span>
      {source === 'recording' && <span className="radio-credit"><a href="https://elevenlabs.io" target="_blank" rel="noopener noreferrer"
        aria-label={t('Głosy syntetyczne ElevenLabs', 'Synthetic voices by ElevenLabs')}>ElevenLabs</a></span>}
    </div>
  </section>
}

function ManualPlayer({ autoplay, onQuestion }: Omit<PlayerProps, 'guided'>) {
  const started = useRef(false)
  const questionSent = useRef(false)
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
  const timeline = useMemo(() => {
    let duration = 0
    const starts = lines.map(entry => {
      const start = duration
      duration += entry.durationMs ?? 0
      return start
    })
    const question = lines.findIndex(entry => entry.id === 'fan-2')
    return { question, at: lines[question]?.cues?.[1]?.atMs, starts, duration: lines.every(entry => entry.durationMs) ? duration : 0 }
  }, [lines])

  // A slow frame may skip the cue itself. Pause and replay use the same
  // media clock, and a failed recording must never block the presentation.
  const reached = timeline.question >= 0 && (index > timeline.question ||
    (index === timeline.question && timeline.at !== undefined && position >= timeline.at))
  useEffect(() => {
    if (!autoplay || !onQuestion || questionSent.current || (!reached && state !== 'failed' && state !== 'finished')) return
    questionSent.current = true
    onQuestion()
  }, [autoplay, onQuestion, reached, state])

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
  useEffect(() => {
    if (autoplay && !started.current && lines.length > 0) {
      started.current = true
      play(0)
    }
  }, [autoplay, lines])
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
  const action = playing ? t('Pauza', 'Pause') : state === 'paused' ? t('Wznów rozmowę', 'Resume conversation') : t('Odtwórz rozmowę', 'Play conversation')
  const replay = t('Powtórz rozmowę', 'Replay conversation')
  const sound = muted ? t('Włącz dźwięk', 'Unmute') : t('Wycisz', 'Mute')
  const transcriptLabel = t('Tekst rozmowy', 'Transcript')
  const ratio = state === 'finished' ? 1 : timeline.duration
    ? ((timeline.starts[index] ?? 0) + Math.min(position, line?.durationMs ?? 0)) / timeline.duration
    : index / (lines.length || 1)
  return (
    <section className="radio" aria-label={t('Rozmowa demonstracyjna', 'Demo conversation')} data-playing={playing} data-speaker={line?.speaker}>
      <audio ref={audio} preload="none" onEnded={advance} onError={() => {
        if (audio.current?.hasAttribute('src')) setState('failed')
      }} />
      <div className="radio-title">
        <span className="speaker">{line ? speakerName(line.speaker) : t('Rozmowa', 'Conversation')} {line && <small>{index + 1}/{lines.length}</small>}</span>
        <span className="radio-credit">{t('Głosy', 'Voices')} <a href="https://elevenlabs.io" target="_blank" rel="noopener noreferrer">ElevenLabs</a></span>
        <span className="radio-languages">{t('Napisy PL', 'Subtitles EN')}</span>
      </div>
      {line && cue && (
        <>
          <div className="speech">
            <div className="portrait" aria-hidden>
              {line.speaker === 'fan' ? <Headphones /> : <ShieldCheck />}
            </div>
            <div aria-live="polite" aria-atomic="true">
              <div key={cue.de} className="captions">
                <Subtitles line={cue} />
              </div>
            </div>
          </div>
          <div className="radio-bar">
            <button type="button" className="play" aria-label={action} onClick={toggle}>
              {playing ? <Pause /> : <Play />}
            </button>
            <div className="waveform" role="progressbar" aria-label={t('Postęp rozmowy', 'Conversation progress')} aria-valuenow={Math.round(100 * ratio)}>
              {Array.from({ length: 44 }, (_, i) =>
                <i key={i} style={{ height: (20 + Math.abs(Math.sin(i*3.59)*Math.cos(i*.72))*75) + '%', animationDelay: i*-.09+'s' }}
                  data-elapsed={i/44 < ratio} />)}
            </div>
            <button type="button" className="icon" data-tip={replay} aria-label={replay} onClick={() => play(0)}><RotateCcw /></button>
            <button type="button" className="icon" aria-label={sound} data-tip={sound}
              onClick={() => { if (audio.current) audio.current.muted = !muted; setMuted(!muted) }}>
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button type="button" className="icon" data-tip={transcriptLabel} aria-label={transcriptLabel} aria-haspopup="dialog" onClick={() => {
              if (playing) toggle()
              setTranscript(true)
            }}><Captions /></button>
          </div>
          {state === 'finished' && <p className="sr-only" role="status">{t('Nagranie zakończone. Sprawdź bieżący tekst oferty.', 'Recording finished. Check the current offer text.')}</p>}
        </>
      )}
      {state === 'failed' && (line
        ? <p className="radio-note" role="alert">{t('Dźwięk jest niedostępny. Otwórz tekst rozmowy lub spróbuj ponownie.', 'Audio unavailable. Open the transcript or try again.')}</p>
        : <div className="radio-note" role="alert">{t('Nie udało się wczytać rozmowy.', 'Could not load the conversation.')}
            <button type="button" className="small" onClick={() => setVersion(v => v + 1)}>{t('Wczytaj nagranie', 'Reload recording')}</button>
          </div>)}
      {transcript && (
        <Modal title={transcriptLabel} close={() => setTranscript(false)}>
          <ol className="transcript">
            {lines.map(item => (
              <li key={item.id}>
                <strong>{speakerName(item.speaker)}</strong>
                <Subtitles line={item} />
              </li>
            ))}
          </ol>
          <details>
            <summary>{t('Oryginalny zapis po niemiecku', 'Original German transcript')}</summary>
            {lines.map(item => <p key={item.id} lang="de">{item.de}</p>)}
          </details>
          <p>{t('Niemieckie nagranie · Głosy syntetyczne ElevenLabs', 'German audio · Synthetic voices by ElevenLabs')}</p>
        </Modal>
      )}
    </section>
  )
}
