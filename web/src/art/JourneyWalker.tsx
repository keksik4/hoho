import type { ReactNode } from 'react'
import type { Account } from '../logic.ts'

const ink = '#233752'
const skin = '#ffbe90'
const sun = '#ffc53f'
const cream = '#fffdf5'

type WinterOutfit = boolean | 'festive'

function HolidayCap() {
  return (
    <g className="j-cap" fill="#e24f42">
      <path d="M-69-178Q-63-230-18-226Q23-227 40-184L-45-170Q-46-193-35-203Q-51-198-58-175Z" />
      <path d="M-27-215Q-10-224 5-212m9 6 6 6" fill="none" stroke="#ff9e7b" strokeWidth="5" />
      <path d="M-53-179Q-19-199 38-189Q52-186 45-171Q-7-180-45-163Q-59-163-53-179Z" fill="#fffdf3" />
      <path d="M-45-170Q-6-186 39-177" fill="none" stroke="#d3e2ef" strokeWidth="4" />
      <circle className="j-pom" cx="-65" cy="-171" r="13" fill="#fffdf4" />
    </g>
  )
}

function Head({ ola, winter }: { ola: boolean; winter: WinterOutfit }) {
  return (
    <g className="j-head">
      <path d="M-39-151Q-35-185 5-184T45-145L46-131Q45-109 13-108Q-20-106-30-121Z" fill={skin} />
      <path d="M-25-138Q-43-151-43-132Q-37-117-25-125" fill={skin} />
      {ola ? (
        <g fill="#70384b">
          <circle cx="-34" cy="-183" r="20" />
          <path d="M-41-172Q-37-180-25-181" stroke={sun} strokeWidth="7" />
          <path d="M-29-134Q-57-136-44-172T7-194Q45-195 50-157Q30-156 19-174Q6-151-22-149Z" />
          <path d="M5-180q-5 10-19 15" fill="none" stroke="#ad6256" strokeWidth="5" />
          <path d="M36-169l5-8m-11 5 4-9" stroke="#ffc764" />
          <circle cx="-32" cy="-125" r="6" fill={sun} />
        </g>
      ) : (
        <>
          <path fill="#694136" d="M-31-132Q-58-135-49-151Q-62-171-40-179Q-43-203-19-193Q-8-209 7-195Q23-205 29-187Q52-196 48-177Q63-164 48-159Q36-150 27-163Q13-149 1-160Q-13-147-23-154L-24-133Z"/>
          <path d="M-12-182q4-8 12-4m15 4q8-4 9 2m9 6q9-4 9 4" fill="none" stroke="#aa6452" strokeWidth="5"/>
          <path d="M-41-133Q-39-184-3-197C-34-201-55-181-51-141Z" fill={sun} />
          <g transform="rotate(-8 -35 -136)">
            <rect x="-51" y="-155" width="31" height="41" rx="14" fill={sun} />
            <ellipse cx="-38" cy="-135" rx="8" ry="12" fill="#ec893b" strokeWidth="2.5" />
          </g>
        </>
      )}
      {winter === 'festive' ? <HolidayCap /> : winter && <g fill={ola ? '#54baad' : '#dd5149'}>
        <path d="M-50-177Q-54-213-18-219Q24-227 40-188L37-181Z" />
        <path d="M-33-194q3-14 17-17M-8-212h2" stroke="#fff9dd" strokeOpacity=".64" fill="none" strokeWidth="4" />
        <path d="M-53-178Q-20-199 41-187L45-172Q-5-181-51-164Z" fill={ola ? '#87d7bf' : '#f07150'} />
        <path d="M-43-175Q-14-190 36-180" stroke="#963e3c" strokeOpacity=".64" strokeWidth="7" strokeDasharray="2 7" fill="none" />
      </g>}
      <path d="M4-151l7-1m20 0 6 1" strokeWidth="2.5" />
      <g className="j-eyes" stroke="none" fill={ink}>
        <ellipse cx="9" cy="-138" rx="4.7" ry="8" />
        <ellipse cx="35" cy="-139" rx="4.3" ry="7.5" />
        <path d="M10-141h.1m26-1h.1" stroke={cream} strokeWidth="3" />
      </g>
      <path d="M-3-126h4m36 0h3" stroke="#ed8064" strokeWidth="4.5" />
      <g fill="none" strokeWidth="2.7">
        <path className="j-smile" d="M16-124q6 7 12-1" />
        <path className="j-frown" d="M17-120q5-6 10-1" />
        <path className="j-grin" d="M4-136q5-9 10 0m16-1q5-9 10 0M15-125h15q-8 14-15 0Z" />
      </g>
      {winter && <g transform="translate(50 -124)">
        <path className="wj-breath" d="M0 0Q0-8 7-6Q12-16 20-7Q29-5 22 1Q18 6 11 2Q3 6 0 0Z" fill="#fff" stroke="none" />
      </g>}
    </g>
  )
}

// Positions are in the actor's local space, with the ground at y=0.
// The supporting ankle moves exactly opposite the distance covered by the body.
export const stride = 104
const tau = 2 * Math.PI
const idleLeg = (near: boolean) => ({ x: near ? -15 : 14, y: -11, angle: 0 })
type Foot = ReturnType<typeof idleLeg>

function footAt(near: boolean, cycles: number, weight: number): Foot {
  const phase = (cycles + (near ? .5 : 0)) % 1
  const swing = Math.max(0, 2 * phase - 1)
  const lift = Math.sin(Math.PI * swing)
  const step = phase <= .5 ? 1 - 4 * phase : 2 * (swing - Math.sin(tau * swing) / Math.PI) - 1
  const walkingX = (near ? -5 : 5) + step * stride / 4
  return {
    x: walkingX * weight + idleLeg(near).x * (1 - weight),
    y: -11 - 15 * lift * (1.24 - .48 * swing) * weight,
    angle: 30 * Math.sin(swing * tau) * lift * weight,
  }
}

function legPath(near: boolean, toe: Foot, rise = 0, weight = 0) {
  const x = near ? -8 : 8
  const y = -51 - rise
  const dx = toe.x - x
  const dy = toe.y - y
  // Two equal segments meet at the forward of the two possible knee positions.
  const length = Math.hypot(dx, dy)
  // On coming to rest the actor faces the viewer in three-quarter profile.
  const projection = .21 + .79 * weight
  const bend = projection * Math.sqrt(Math.max(0, 25 ** 2 - (length / 2) ** 2)) / length
  const kneeX = x + dx / 2 + dy * bend
  const kneeY = y + dy / 2 - dx * bend
  return `M${x} ${y}L${kneeX} ${kneeY}L${toe.x} ${toe.y}`
}

function shoePosition(foot: Foot) {
  return `translate(${foot.x} ${foot.y}) rotate(${foot.angle})`
}

export function Leg({ near, ola, shoe }: { near: boolean; ola?: boolean; shoe?: string }) {
  const foot = idleLeg(near)
  const denim = shoe ? (near ? '#4a6481' : '#354c68') : ola ? (near ? '#7470ad' : '#535482') : (near ? '#44577d' : '#334566')
  return (
    <g data-leg={near ? 'near' : 'far'}>
      <g data-trouser="" fill="none">
        <path d={legPath(near, foot)} strokeWidth="23" />
        <path d={legPath(near, foot)} strokeWidth="17" stroke={denim} />
      </g>
      <g data-foot="" transform={shoePosition(foot)}>
        <path d="M-9-5h18v7H-9Z" fill={cream} />
        <path d="M-10-1Q-9-7 0-5L6-8Q12-8 15-3Q27-1 25 7H-11Z" fill={shoe ?? (ola ? '#6fd9bb' : sun)} />
        <path d="M-11 5h36v5h-36Z" fill={cream} strokeWidth="2.6" />
        <path d="M9-5 6-1m8-3-2 3" strokeWidth="2" />
      </g>
    </g>
  )
}

export function Arm({ near, shirt, knit, mitten, children }: {
  near: boolean; shirt: string; knit?: boolean; mitten?: string; children?: ReactNode
}) {
  return (
    <g transform={mitten ? near ? 'translate(-24 -91)' : 'translate(23 -92)' : near ? 'translate(-18 -91)' : 'translate(19 -92)'}>
      <g data-arm={near ? 'near' : 'far'}>
        <g className={near ? 'j-near-arm' : 'j-far-arm'}>
          <g transform="translate(0 20)">
            <g data-elbow="">
              <g className={near ? 'j-forearm' : 'j-wrist'}>
                <path d="M-8-5Q-10 6 4 18L13 13Q11 3 8-6Z" fill={shirt} />
                <g transform="translate(9 15)">
                  {!near && <g className="j-phone" transform="rotate(74)">
                    <rect x="-5" y="-21" width="19" height="31" rx="5" fill="#4585ff"/>
                    <circle cx="7" cy="-15" r="2.4" fill={cream} strokeWidth="1.5" />
                  </g>}
                  {children}
                  <path d="M-6-4Q-9 8 4 9Q14 8 12 0Q11-4 8-4Z" fill={mitten ?? skin} />
                  <path d="M-10-6 5-13 9-6-7 1Z" fill={cream} />
                </g>
              </g>
            </g>
          </g>
          <path d="M-11 17Q-17-10 0-11Q13-10 10 16L8 21Q-2 24-11 17Z" fill={shirt} />
          {knit && <path d="M-10 2l5 5 5-5 5 5 5-5M-9 12H8" fill="none" stroke={cream} strokeWidth="2.6" />}
        </g>
      </g>
    </g>
  )
}

export function Walker({ person, partner = false, winter = false }: { person: Account; partner?: boolean; winter?: WinterOutfit }) {
  const ola = person === 'ola'
  const knit = winter === 'festive'
  const shirt = knit ? ola ? '#be4351' : '#24745f' : ola ? '#f47763' : '#4076f5'
  const accent = ola ? '#60d4b9' : sun
  const scarf = ola ? '#49b3a4' : '#e35b4c'
  return (
    <g className={partner ? 'j-partner' : 'j-lead'} stroke={ink} strokeWidth="3.5">
      <ellipse rx="59" ry="8" cy="2" fill="#52647f" opacity=".22" stroke="none" />
      <g className="j-response">
        <Leg near={false} ola={ola} />
        <Leg near ola={ola} />
        <g data-torso="">
          <g className="j-breathe">
            <Arm near={false} shirt={shirt} knit={knit} />
            {ola && <path d="M-40-162Q-68-153-52-126Q-65-110-51-104Q-63-83-37-70L-7-108Z" fill="#70384b"/>}
            <g className="j-pack">
              <rect x="-49" y="-105" width="33" height="51" rx="14" fill={ola ? '#905694' : '#ee824d'} />
              <rect x="-55" y="-84" width="15" height="24" rx="6" fill={accent} />
            </g>
            {winter && <g className="wj-scarf" fill={scarf}>
              <path d="M-21-115C-44-123-56-103-85-117L-89-103Q-64-88-23-104Z" />
              <path d="M-77-110l-2 9m9-7-1 9" stroke="#ffedc3" strokeWidth="3" />
              <path d="M-86-115l-5-1m4 7-6-2m4 7-4-1" />
            </g>}
            <path d="M-23-66h48l4 15Q6-44-25-50Z" fill={ola ? '#7470ad' : '#44577d'} />
            <path d="M-25-112Q-38-101-29-86L-32-58Q-4-52 30-58L27-94Q20-118-6-115Z" fill={shirt} />
            <path d="M-30-65Q-2-58 29-65L30-57Q-3-51-32-57Z" fill={knit ? ola ? '#8e3248' : '#1c574e' : ola ? '#d55952' : '#315bc0'} />
            <path d="M-22-106Q-44-98-39-116Q-33-126 0-111Z" fill={shirt} />
            <path d="M4-100v10m9-10v9" stroke={cream} strokeWidth="2.5" />
            <path d="M-18-108 24-71l7-9-41-34Z" fill={accent} strokeWidth="2.5" />
            <rect x="7" y="-86" width="32" height="20" rx="6" transform="rotate(28 19 -76)" fill={accent} strokeWidth="2.8" />
            <path d="M17-81l14 7" strokeWidth="2.2" />
            <Arm near shirt={shirt} knit={knit} />
            <g data-neck="">
              <Head ola={ola} winter={winter} />
              {winter && <g fill={scarf}>
                <path d="M-26-114Q1-105 27-112Q36-108 28-98Q1-90-28-102Q-33-109-26-114Z" />
                <path d="M10-104v6m7-7v6" stroke="#ffedc3" strokeWidth="3" />
              </g>}
            </g>
          </g>
        </g>
      </g>
    </g>
  )
}

function bindLimb(root: SVGGElement, near: boolean) {
  const side = near ? 'near' : 'far'
  const leg = root.querySelector(`[data-leg="${side}"]`)!
  const trouser = leg.querySelectorAll('[data-trouser] path')
  const shoe = leg.querySelector('[data-foot]')!
  const arm = root.querySelector(`[data-arm="${side}"]`)!
  const elbow = arm.querySelector('[data-elbow]')!
  const book = arm.querySelector('[data-carry="book"]')
  const bag = arm.querySelector('[data-carry="bag"]')
  return (cycles: number, weight: number, rise: number) => {
    const foot = footAt(near, cycles, weight)
    const line = legPath(near, foot, rise, weight)
    trouser.forEach(path => path.setAttribute('d', line))
    shoe.setAttribute('transform', shoePosition(foot))
    const swing = Math.cos(tau * cycles) * (near ? 1 : -1)
    const shoulder = -(book ? 11 : bag ? 22 : 35) * swing * weight
    const bend = book ? -26 - 5 * swing * weight : -(14 + 12 * swing) * weight
    arm.setAttribute('transform', `rotate(${shoulder})`)
    elbow.setAttribute('transform', `rotate(${bend})`)
    bag?.setAttribute('transform', `rotate(${-bend - shoulder * .66}) translate(0 28) scale(.8)`)
  }
}

// Only these joints are updated during a walk. React owns facial expressions
// and props; incoming replies cannot reset the step currently in progress.
export function bindWalker(root: SVGGElement) {
  const torso = root.querySelector('[data-torso]')!
  const neck = root.querySelector('[data-neck]')!
  const near = bindLimb(root, true)
  const far = bindLimb(root, false)
  return (distance: number, weight: number) => {
    const cycles = distance / stride
    const bob = Math.sin(tau * cycles) ** 2
    const rise = (6 * bob - 2) * weight
    far(cycles, weight, rise)
    near(cycles, weight, rise)
    torso.setAttribute('transform', `translate(0 ${-rise}) rotate(${3 * weight} 0 -50)`)
    neck.setAttribute('transform', `rotate(${(1 - bob * 3) * weight} 0 -112)`)
  }
}
