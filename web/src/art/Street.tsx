import type { Decision } from '../../../shared/contract.ts'
import type { Phase } from '../useOperation.ts'
import { Fan, Guide } from './People.tsx'

const cream = '#fff9e8'
const ink = '#12264a'
const gold = '#ffdb46'
const coral = '#ff7054'
const n = (count: number) => Array.from({length:count}, (_,i)=>i)

export function Kiosk({ phase, decision }: { phase?: Phase; decision?: Decision }) {
  return (
    <g transform="translate(544 703)" strokeWidth="5">
      <ellipse cx="9" cy="0" rx="222" ry="15" stroke="none" fill="#22294a" opacity=".23"/>
      <path d="M-148-286H150V-11H-148Z" fill="#e05245" />
      <path d="M-129-264H130V-103H-129Z" fill="#39356d" />
      <path d="M-125-209q83-6 101-64H-125ZM125-209q-83-6-101-64h101Z" stroke="none" fill="#242351" />
      <path d="M-145-268v131h16v-131M131-268v131h16v-131" fill={cream} strokeWidth="3" />
      <path d="M-113-300v-32q0-30 30-30H83q30 0 30 30v32Z" fill={gold}/>
      <path d="M-99-303v-25q0-20 20-20H78q20 0 20 20v25" fill="#ffefac" stroke="none"/>
      <text className="booth-type" y="-315" textAnchor="middle" fill={ink} stroke="none">KASA</text>
      {[-91,91].map(x=><circle key={x} cx={x} cy="-332" r="7" strokeWidth="3" fill={cream}/>)}
      <path d="M-151-306H151L175-269H-175Z" fill={coral} />
      {n(9).map(i => (
        <path key={i} d={`M${-151+i*33.56}-306h33.56L${-175+(i+1)*38.89}-269v11a19.445 19.445 0 0 1-38.89 0v-11Z`}
          fill={i%2 === 0 ? coral : cream} strokeWidth="3.8" />
      ))}
      <path d="M-172-269h344" strokeWidth="3.6" />
      <g transform="translate(0 -147)">
        <Guide phase={phase} decision={decision} />
      </g>
      <rect x="-155" y="-121" width="310" height="103" rx="5" fill={coral}/>
      {n(14).map(i => <path key={i} d={`M${-137+i*21}-107v87`} stroke="#d44f42" strokeWidth="3" />)}
      <rect x="-164" y="-133" width="328" height="21" rx="6" fill={cream}/>
      <path d="M-149-125H149" stroke="#fff" strokeWidth="5"/>
      <rect x="-164" y="-23" width="328" height="21" rx="5" fill="#464b86" />
      <g transform="translate(0 -69)">
        <path d="M-54-28Q-79-11-54 1V23Q-54 29-46 29H46Q54 29 54 23V1Q79-11 54-28Z" fill={gold}/>
        <path d="M-36 0h9l5-12 8 24 8-34 9 44 8-33 9 20 7-14 3 5h8" strokeWidth="5" fill="none" />
      </g>
      <path d="M-86-143q6-19 18-11 11-7 19 6l4 14h-46Z" fill={cream} strokeWidth="4"/>
      <path d="M-70-144v10m11-12v10" strokeWidth="3" />
    </g>
  )
}

export function Tram() {
  return (
    <g strokeWidth="4">
      <ellipse rx="293" ry="12" cx="-10" cy="4" fill="#27304c" stroke="none" opacity=".25"/>
      <path d="M-104-136l-46-27 53-32h63m-88 0h60" strokeWidth="6" fill="none" />
      <rect x="-187" y="-147" width="141" height="25" rx="9" fill="#43558d"/>
      {[-230,-146,160,232].map(x=><g key={x}><circle cx={x} cy="-15" r="19" fill={ink}/><circle cx={x} cy="-15" r="10" fill="#94b7da"/></g>)}
      <g className="suspension">
        <path d="M-283-124Q-279-136-251-136H216Q247-136 259-117Q292-59 278-30Q269-13 244-13H-254Q-290-17-290-61Z" fill="#3661d8"/>
        <path d="M-281-120Q-274-131-248-131H217Q235-131 247-120" fill="none" stroke="#aaddff" strokeWidth="6"/>
        <path d="M-286-99H265L276-71H-288Z" fill={cream}/>
        <path d="M-288-65H280V-43H-288Z" fill={gold} />
        {[-248,-183,-118,-53,12,77,142].map((x,i) => (
          <g key={x}>
            <rect x={x-28} y="-112" rx="7" width="55" height={i===2||i===5?95:54} fill="#34517b"/>
            <path d={`M${x-23}-102l4-5h40l-44 42Z`} fill="#93bce0" opacity=".57" stroke="none" />
            {i===2||i===5 ? <path d={`M${x}-112v95`} /> : (
              <g transform={`translate(${x} -61)`}>
                <circle cy="-16" r="12" fill={['#ffc092','#b47052','#ffd5a1'][i%3]} strokeWidth="3" />
                <path d="M-12-17Q-14-36 1-31T12-21L6-23Q2-17-12-17" fill={ink} strokeWidth="2"/>
                <path d="M-16 0Q-16-11-3-11H5Q16-9 16 0Z" fill={i%2?coral:cream} strokeWidth="3"/>
              </g>
            )}
          </g>
        ))}
        <path d="M188-107Q188-113 194-113H250Q266-82 273-59H196Q188-59 188-67Z" fill="#253a64" />
        <path d="M196-106h43l-40 38" fill="#a9c5e1" opacity=".66" stroke="none" />
        <path d="M186-44H280L271-31H187Z" fill={cream} />
        <rect x="-20" y="-134" width="127" height="20" rx="5" fill={ink} strokeWidth="2" />
        <text x="43" y="-119" fill={gold} fontSize="13" textAnchor="middle" fontWeight="900" stroke="none">01 FESTIWAL</text>
        <circle cx="248" cy="-38" r="8" fill={gold}/>
        <circle cx="-262" cy="-38" r="8" fill={coral}/>
      </g>
    </g>
  )
}

export function StopSign() {
  return (
    <g transform="translate(-315 0)">
      <rect x="-5" y="-302" width="10" height="302" rx="5" fill="#637dae"/>
      <path d="M-17 0v-27q18-17 34 0V0Z" fill="#647eae"/>
      <rect x="-48" y="-323" width="96" height="94" rx="17" fill="#fffdf3" />
      <rect x="-26" y="-304" width="52" height="47" rx="9" fill="#3c74f5" />
      <rect x="-18" y="-295" width="36" height="18" rx="2" fill={cream} strokeWidth="3"/>
      <path d="M0-305v-8m-8 0H8M-10-256l-12 14m32-14 12 14m-36-5h28"/>
      <circle cx="-13" cy="-267" r="4" fill={gold} stroke="none"/><circle cx="13" cy="-267" r="4" fill={gold} stroke="none"/>
      <path d="M-51-217H42L68-196L42-174H-51Z" fill={gold}/>
      <text fill={ink} className="sign-type" stroke="none" x="0" y="-189" textAnchor="middle">PARK</text>
    </g>
  )
}

export function Meeting() {
  return (
    <g transform="translate(1480 705)" strokeWidth="4.3">
      <StopSign />
      <g transform="translate(281 -2)">
        <rect x="-109" y="-89" width="238" height="46" rx="9" fill={coral} />
        <path d="M-108-66h233M-96-48v47M111-48v47" strokeWidth="6"/>
        <rect x="-114" y="-50" width="248" height="16" rx="5" fill={gold} />
      </g>
      <g transform="translate(-142 0) scale(1.18)"><Fan /></g>
      <g transform="translate(127 0) scale(-1.18 1.18)"><Fan ola /></g>
      <g transform="translate(0 -93) scale(.88)">
      <g className="trade-mark">
        <path d="M-55-270h110l-24-25m24 25-24 25M55-217H-55l24-25m-24 25 24 25" strokeWidth="13" stroke={cream} fill="none"/>
        <path d="M-55-270h110l-24-25m24 25-24 25M55-217H-55l24-25m-24 25 24 25" strokeWidth="6" fill="none"/>
      </g>
      </g>
    </g>
  )
}
