import { CatHead, DogHead } from '../FamilyFigure.tsx'
import { stride } from './JourneyWalker.tsx'

const ink = '#233752'
const snow = '#fffdf1'
const tau = 2 * Math.PI
const stepLength = stride * .8
const legs = [
  { rear: true, near: false, x: -27 },
  { rear: false, near: false, x: 30 },
  { rear: true, near: true, x: -39 },
  { rear: false, near: true, x: 16 },
]

function Paw({ cat, index }: { cat: boolean; index: number }) {
  const { near, x } = legs[index]!
  const fur = cat ? near ? '#ed8a43' : '#c2602c' : near ? '#ffcb75' : '#d97937'
  const path = `M${x} -47V-9`
  return <g data-paw={index}>
    <path d={path} stroke={ink} strokeWidth="19" />
    <path d={path} stroke={fur} strokeWidth="12" />
    <g transform={`translate(${x} -9)`}>
      <path d="M-7 0Q-7-7 4-5Q17-4 14 7H-7Z" fill={cat ? snow : fur} strokeWidth="3" />
      <path d="M4 3v3m5-3v3" stroke={cat ? '#b9552d' : '#d97937'} strokeWidth="2" />
    </g>
  </g>
}

export function Pet({ cat }: { cat: boolean }) {
  const fur = cat ? '#ed8a43' : '#ffcb75'
  return <g data-pet={cat ? 'cat' : 'dog'}>
    <Paw cat={cat} index={0} /><Paw cat={cat} index={1} />
    <g data-back="">
      <g className="j-pet-tail">
        {cat ? <>
          <path d="M-40-51Q-76-49-69-87T-89-116" strokeWidth="18" />
          <path d="M-40-51Q-76-49-69-87T-89-116" stroke={fur} strokeWidth="11" />
          <path d="M-69-80v-1m-.5-15v-1m-6-14-1-1" stroke="#b9552d" strokeWidth="11" />
        </> : <>
          <path d="M-44-44Q-88-43-91-77Q-90-101-75-88Q-69-65-43-64Z" fill="#d97937" />
          <path d="M-88-72Q-93-93-79-88Q-76-87-74-79L-77-80L-81-75L-85-78Z" fill="#fff0d4" stroke="none" />
        </>}
      </g>
      <path d="M-45-72Q-36-79-4-76Q14-76 25-86Q52-75 41-47Q35-22-9-33Q-29-30-45-33Q-65-45-45-72Z" fill={fur} />
      <path d="M-5-51Q17-39 23-68L41-55Q35-27 21-33Q6-33-5-51Z" fill={snow} stroke="none" />
      {cat ? <path d="M-41-70l2 9m11-12 2 14m11-14v9" stroke="#b9552d" strokeWidth="6" />
        : <path d="M-48-66Q-43-75-28-73Q-18-51-39-55Q-49-57-48-66Z" fill="#d97937" stroke="none" />}
    </g>
    <Paw cat={cat} index={2} /><Paw cat={cat} index={3} />
    <g data-pet-neck="">
      <path d="M7-68Q28-55 49-64L48-53Q23-45 3-58Z" fill={cat ? '#e84944' : '#338970'} />
      <circle cx="34" cy="-48" r="6" fill="#ffca50" strokeWidth="3" />
      <g className="j-pet-head">
        <g transform="translate(30 -11) scale(.93 .97)">
          {cat ? <CatHead /> : <DogHead />}
        </g>
      </g>
    </g>
  </g>
}

export function bindPet(root: SVGGElement) {
  const cat = root.dataset.pet === 'cat'
  const back = root.querySelector('[data-back]')!
  const head = root.querySelector('[data-pet-neck]')!
  const tail = root.querySelector('.j-pet-tail')!
  const ears = root.querySelectorAll('.ff-ear')
  const pom = root.querySelector('.ff-pom')!
  const paws = legs.map(({ x, near, rear }, i) => {
    const paw = root.querySelector(`[data-paw="${i}"]`)!
    const paths = paw.querySelectorAll(':scope > path')
    const foot = paw.querySelector('g')!
    // Figa trots in diagonal pairs. Rudy places each paw a quarter cycle apart.
    const offset = (near ? .5 : 0) + (rear ? cat ? .25 : .5 : 0)
    return (cycles: number, weight: number, rise: number) => {
      const phase = (cycles + offset) % 1
      const swing = Math.max(0, phase * 2 - 1)
      const direction = phase <= .5 ? 1 - phase * 4 : 2 * (swing - Math.sin(tau * swing) / Math.PI) - 1
      const dx = direction * stepLength / 4 * weight + (near ? -3 : 3)
      const lift = Math.sin(Math.PI * swing) * weight
      const y = -9 - (near ? 0 : 4) - lift * 12
      const bend = (rear ? 1 : -1) * (4 + 8 * lift)
      const path = `M${x} ${-47 - rise}L${x + dx / 2 + bend} ${(y - 47 - rise) / 2}L${x + dx} ${y}`
      paths.forEach(part => part.setAttribute('d', path))
      foot.setAttribute('transform', `translate(${x + dx} ${y}) rotate(${Math.sin(tau * swing) * 22 * lift})`)
    }
  })
  return (distance: number, weight: number) => {
    const cycles = distance / stepLength
    const phase = cycles * tau
    const rise = (Math.sin(phase) ** 2 * (cat ? 3 : 6) - 1) * weight
    const bob = Math.sin(phase * 2 - .8) * weight
    for (const paw of paws) paw(cycles, weight, rise)
    back.setAttribute('transform', `translate(0 ${-rise}) rotate(${Math.sin(phase) * 2 * weight} 0 -49)`)
    head.setAttribute('transform', `translate(${weight * 5} ${-rise}) rotate(${3 * bob} 30 -64)`)
    ears.forEach(ear => ear.setAttribute('transform', `rotate(${11 * bob} 36 -104)`))
    pom.setAttribute('transform', `translate(0 ${4 * bob})`)
    tail.setAttribute('transform', `rotate(${Math.sin(phase) * (cat ? 9 : 19) * weight} -42 -56)`)
  }
}
