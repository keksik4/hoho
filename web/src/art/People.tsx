import type { Phase } from '../useOperation.ts'
import type { Decision } from '../../../shared/shop.ts'

const dark = '#12264a'
const gold = '#ffdb46'
const white = '#fffcf0'
const skin = '#ffbf8b'

// Heads, shoes and hands are separate groups so gestures keep their pivots.
export function Fan({ ola = false, phone = false }: { ola?: boolean; phone?: boolean }) {
  const shirt = ola ? '#ff785e' : '#3f74ff'
  return (
    <g className={ola ? 'ola' : 'max'} stroke={dark} strokeWidth="4.3" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="-4" cy="-1" rx="75" ry="10" stroke="none" fill="#22294a" opacity=".23" />
      {ola && <path d="M-59-210Q-83-194-68-180Q-88-157-68-144Q-85-117-61-109Q-69-81-39-79L24-96Q63-110 40-138L28-207Z" fill="#703440"/>}
      <g className="shoes">
        {[-1,1].map(side => (
          <g key={side} transform={`translate(${side*22} 0)`}>
            <path d="M-14-36v21h29v-21" fill={white} />
            <path d="M-12-27h24" stroke={shirt} strokeWidth="5"/>
            <path d="M-17-21Q-9-24-2-19L10-21Q20-27 31-19Q42-13 37-3H-18Z" fill={ola ? '#6fe9bc' : gold} />
            <path d="M-18-8Q18-6 39-9V-2Q38 2 32 2H-15Q-21 1-18-8Z" fill={white} strokeWidth="3" />
            <path d="M11-20l-4 5m12-6-4 6" fill="none" strokeWidth="2.6"/>
          </g>
        ))}
        <path d="M-40-91Q-51-72-40-44L-41-34Q-24-29-4-34L1-65L6-34Q25-27 44-34L41-44Q51-53 40-90Z" fill={ola ? '#716ec8' : '#34436d'} />
        <path d="M-40-44h14m55 0h12M1-65l5-6" fill="none" />
      </g>
      <g className="breathing">
        <path d="M-37-141Q-69-134-63-90Q-60-68-27-77Z" fill={ola ? '#9655b1' : '#ff884c'} />
        <path d="M-50-113q-21-3-15 17l3 9 10 2" fill={gold}/>
        <path d="M24-138q23 2 23 23l-2 23q-15 4-25-3Z" fill={shirt} />
        {phone && (
          <g className="phone">
            <path d="M41-108Q57-98 77-124L88-109Q66-79 39-92Z" fill={skin} />
            <g transform="translate(78 -144) rotate(15)">
              <rect x="-16" y="-19" width="36" height="62" rx="8" fill={dark} />
              <rect x="-12" y="-19" width="32" height="62" rx="7" fill={ola ? '#6fe9bc' : '#648fff'} />
              <circle cx="10" cy="-9" r="5" fill={white} strokeWidth="3" />
              <path d="M-9-11V9" stroke={white} strokeWidth="3"/>
              <path d="M-13 37Q-24 23-15 17Q-1 14 2 28Q1 44-13 37Z" fill={skin} />
            </g>
          </g>
        )}
        <path d="M-34-148Q-60-129-44-112L-46-83Q-6-72 41-83L36-128Q24-152-1-154Z" fill={shirt} />
        <path d="M-45-93Q-5-86 40-93v11Q-5-71-45-82Z" fill={ola ? '#d34449' : '#3051c8'} strokeWidth="3" />
        <path d="M-48-132Q-64-133-49-151L13-149Q21-129-15-123Z" fill={shirt} />
        <path d="M5-126v12m12-14v11" stroke={white} strokeWidth="3"/>
        <path d="M-31-131L32-90l7-12-61-37Z" fill={ola ? '#79dac6' : gold} strokeWidth="3"/>
        <path d="M15-111Q19-119 26-115L46-105Q52-101 47-91L42-85Q39-80 30-83L14-91Q6-95 11-102Z" fill={ola ? '#5bc3ba' : '#ffb326'} strokeWidth="3"/>
        <path d="M18-105l19 10" strokeWidth="2.5"/>
        <path d="M-47-107q-4 13 5 19 16 6 24-9l-3-16" fill={skin} />
        <path d="M-30-137Q-55-133-50-107L-21-102Q-10-118-21-126" fill={shirt} />
        <path d="M-50-113l29 6-2 11-29-6Z" fill={white} strokeWidth="3"/>
        <g className="head">
          <path d="M-52-207Q-38-249 4-246Q56-248 55-197L58-170Q62-145 24-139Q-27-132-39-155L-54-173Z" fill={skin}/>
          {ola ? (
            <g fill="#703440">
              <path d="M-45-180Q-68-181-66-215T-27-251Q-8-268 19-253Q68-251 62-205Q39-200 22-224Q14-196-27-194L-37-174Z"/>
              <circle cx="-49" cy="-244" r="22" />
              <path d="M-55-223q7-11 20-14" stroke={gold} strokeWidth="9" />
              <path d="M3-236q-9 13-27 18" fill="none" stroke="#ba6553" strokeWidth="6"/>
              <path d="M43-220l6-12m-13 8 6-13" stroke="#ffcd5b"/>
            </g>
          ) : (
            <g>
              <path d="M-47-161Q-73-169-64-198Q-78-214-57-225Q-66-250-33-249Q-24-273-4-256Q14-275 28-251Q58-258 55-236Q79-231 60-208Q44-194 32-209Q16-185 1-207Q-9-188-29-196L-28-175Z" fill="#683d39"/>
              <path d="M-25-238q4-12 17-6m17 2q6-10 14 0m7 6q14-3 15 7" fill="none" stroke="#ab6450" strokeWidth="6"/>
            </g>
          )}
          <path d="M-28-166Q-59-191-56-161Q-47-139-28-154" fill={skin}/>
          <g className="blink" fill={dark} stroke="none">
            <ellipse cx="9" cy="-177" rx="5.6" ry="10.5" />
            <ellipse cx="45" cy="-179" rx="5" ry="10" />
            <circle cx="10" cy="-181" r="2" fill={white} />
            <circle cx="46" cy="-183" r="1.8" fill={white} />
          </g>
          <g strokeWidth="3.3" fill="none">
            <path className="smile" d="M19-160q8 9 16-1" />
            <path className="unsure" d="M22-156q5-7 11 0" />
            <path className="delighted" d="M3-177q6-10 12 0m24-1q6-10 12 0M17-161q12 2 21-1q-11 20-21 1Z" />
          </g>
          <path d="M-6-162h5m48-2h3" stroke="#fb8162" strokeWidth="6"/>
          <path d="M3-192l8-2m30-2 7 1" strokeWidth="3.5"/>
          {!ola && (
            <>
              <path d="M-50-179Q-55-250-9-263Q-38-268-57-244Q-77-224-66-178Z" fill={gold} />
              <rect x="-63" y="-198" width="38" height="51" rx="18" fill={gold} transform="rotate(-7 -43 -180)" />
              <ellipse cx="-47" cy="-173" rx="9" ry="16" fill="#ee7e3b" strokeWidth="3"/>
            </>
          )}
          {ola && <circle cx="-41" cy="-152" r="8" fill={gold} strokeWidth="3"/>}
        </g>
      </g>
    </g>
  )
}

export function Guide({ phase, decision }: { phase?: Phase; decision?: Decision }) {
  return (
    <g className="guide" stroke={dark} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
      <g transform="rotate(-7)">
        <path d="M-59-57Q-66-100-12-100Q43-103 43-59" fill="none" strokeWidth="13" />
        <path d="M-59-57Q-66-100-12-100Q43-103 43-59" fill="none" stroke="#597fff" strokeWidth="5" />
        <rect x="36" y="-62" width="22" height="43" rx="10" fill="#4879ff" />
        <path d="M-77-59Q-77-75-62-75H64Q78-75 78-61V-36Q52-24 78-11V13Q78 29 62 29H-60Q-77 29-77 13V-11Q-53-24-77-36Z" fill="#ef9731"/>
        <path d="M-77-68Q-77-83-62-83H64Q78-83 78-70V-44Q52-32 78-19V5Q78 21 62 21H-60Q-77 21-77 5V-19Q-53-32-77-44Z" fill={gold}/>
        <path d="M-64-57v-6q0-9 8-9h62" stroke="#fffcbe" fill="none" strokeWidth="6" />
        <path d="M45-81V20" strokeDasharray="7 12" strokeWidth="4"/>
        {phase ? <g className="thinking" fill={dark} stroke="none">{[-32,-11,10].map((x,i) =>
          <circle key={x} cx={x} cy="-36" r="6" style={{animationDelay:i*.13+'s'}} />)}</g> : (
          <g className="blink" fill={dark}>
            <ellipse cx="-30" cy="-40" rx="4" ry="9"/>
            <ellipse cx="11" cy="-40" rx="4" ry="9"/>
          </g>
        )}
        <path d={decision === 'deny' ? 'M-22-12Q-10-27 2-12' : 'M-23-20Q-11-3 3-20'} fill="none"/>
        <path d="M-42-25h5m55 0h5" stroke="#ff8556" strokeWidth="8"/>
        <path d="M-65-43q-2 38 29 39" fill="none"/>
        <rect x="-41" y="-10" width="16" height="9" rx="4" fill="#3c70ef" strokeWidth="4"/>
        <rect x="-88" y="-61" width="26" height="45" rx="11" fill="#4a83ff"/>
        <path d="M-78-51v12" stroke="#fff9" strokeWidth="4" />
        <g className="wave">
          <path d="M70 10q29 8 36-19" fill="none" strokeWidth="8"/>
          <path d="M97-4Q78-15 83-24T97-24Q84-45 95-48Q101-51 108-35Q106-53 115-51T121-33Q132-45 136-35T125-9Q117 0 97-4Z" fill={white} strokeWidth="4.5"/>
          <rect x="92" y="-10" width="28" height="12" rx="6" fill={white} strokeWidth="4" />
        </g>
      </g>
    </g>
  )
}
