import './panorama.css'

const ink = '#152c50'
const sun = '#ffd046'
const blue = '#4789f9'
const red = '#ff765d'
const cream = '#fff9df'
const sequence = (n: number) => Array.from({ length: n }, (_, i) => i)

function Tree({ x, y, scale = 1, color = '#8ed691' }: { x: number; y: number; scale?: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-5 0v-52H5V0" fill="#ad725c" />
      <path fill={color} d="M-27-50C-45-57-40-83-24-87C-23-119 23-116 23-89C43-85 45-61 31-54C28-32-14-29-27-50Z" />
      <path fill="#213765" opacity=".16" stroke="none" d="M-31-54Q14-45 26-87Q45-75 29-54Q25-39 4-39Q-20-39-31-54" />
      <path d="M0-19v-50m0 22-13-14m13 7 12-14" fill="none" />
      <path d="M-15-88q3-12 15-12M-26-74l1-2" stroke="#fff9" strokeWidth="5" />
    </g>
  )
}

function Wheel() {
  return (
    <g transform="translate(255 144)" strokeWidth="2.8">
      <path d="M-46 99-2 0H2L46 99H34L0 19-34 99Z" fill="#fff3d4" />
      <g className="wheel">
        <circle r="92" fill="none" strokeWidth="5" />
        <circle r="79" fill="none" />
        {sequence(14).map(i => (
          <g key={i} transform={`rotate(${i * 360 / 14})`}>
            <path d="M0 0V-95L34-72-40-83" fill="none" opacity=".65" strokeWidth="1.8" />
            <g transform={`translate(0 -93) rotate(${-i * 360 / 14})`}>
              <g className="gondola">
                <path d="M-10 5V-5Q0-13 10-5V5" fill="#f3f5fe" />
                <path d="M-13 2H13L9 14H-9Z" fill={[red, sun, blue][i % 3]} />
              </g>
            </g>
          </g>
        ))}
        <circle r="19" fill={sun} />
        <circle r="7" fill={cream} />
      </g>
    </g>
  )
}

function Stage() {
  return (
    <g transform="translate(720 250)">
      <path d="M-278-6H278L268 4H-268Z" fill="#374c81" />
      {[-1, 1].map(side => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path d="M192-152H253V-11H192Z" fill="#3c5891" />
          <path d="M200-144H245V-18H200Z" fill="#ff856f" />
          <path d="M223-112L207-76H220L216-51L238-89H225L233-112Z" fill={sun} strokeWidth="3" />
          <path d="M217-152V-211" fill="none" />
          <path d="M217-210Q234-220 249-213T289-214Q281-201 267-196L280-183Q265-179 247-185T217-179Z" fill={side < 0 ? sun : blue} />
          <circle cy="-212" cx="217" r="4" fill={cream} />
        </g>
      ))}
      <path d="M-195-6V-178Q0-279 195-178V-6Z" fill="#3f5c99" />
      <path d="M-173-6V-159Q0-250 173-159V-6Z" fill="url(#led)" />
      <path d="M-195-174Q0-274 195-174V-150Q0-249-195-150Z" fill={sun} />
      {sequence(19).map(i => <circle key={i} cx={(i-9)*20} cy={-211+(i-9)**2*.52} r="4.3" fill={cream} strokeWidth="2" />)}
      {[-1, 1].map(side => (
        <g key={side} transform={`scale(${side} 1)`}>
          {sequence(4).map(i => <path key={i} d={`M173 ${-151+i*34}l21 17-21 17`} fill="#91abde" strokeWidth="2.5"/>)}
          <path className="beam" d="M117-166 127-165 62-6H-48Z" fill="#7ef3fa" stroke="none" />
          <path className="beam other" d="M69-174H78L169-45V-10H98Z" fill="#fff4a8" stroke="none" />
          <path d="M115-168l20 7-5 14-21-7Z" fill="#8feaf9" />
          <path d="M61-182l18-5 6 14-18 5Z" fill={cream} />
          <path d="M133-10v-92h37v92Z" fill="#293d65" />
          {[-80, -35].map(y => (
            <g key={y}>
              <circle cx="151" cy={y} r="13" fill="#798cd1" />
              <circle cx="151" cy={y} r="6" fill={ink} />
            </g>
          ))}
        </g>
      ))}
      <g transform="rotate(-6)">
        <path d="M-104-105l-13-2M101-119l13-8M-92-64l-12 9M92-70l18 1" stroke="#ffa4c3" strokeWidth="5" />
        <text className="neon" y="-109" textAnchor="middle" fill={cream}>NEON</text>
        <text className="neon" y="-57" textAnchor="middle" fill={sun}>PARK</text>
      </g>
      <g strokeWidth="2.5">
        <circle className="bounce" cy="-36" r="12" fill="#ffbb82"/>
        <path d="M-12-36q8-2 13-9 5 7 12 6Q10-52 0-51T-12-36" fill={ink}/>
        <path d="M-24-20-43-42m67 22 17-23" stroke={cream} strokeWidth="8"/>
        <path d="M-19-9Q-19-29 0-29T19-9Z" fill={sun} />
        <rect x="-47" y="-20" width="94" height="14" fill={blue}/>
      </g>
      <rect x="-206" y="-10" width="412" height="12" fill="#6b87bc"/>
      <g strokeWidth="2">
        {sequence(31).map(i => (
          <g key={i} transform={`translate(${(i-15) * 13},${1+i%3*3})`}>
            <g className="fan" style={{ animationDelay: -i*.23 + 's' }}>
              {i%3 === 1 && <path d="M-5-4-11-18m16 14 9-21" fill="none" strokeWidth="4" />}
              <circle cy={-11} r={6} fill={ink}/>
              <path d="M-9 3Q-9-8 0-8T9 3Z" fill={[blue, sun, red, '#8365ce', cream][i%5]}/>
            </g>
          </g>
        ))}
      </g>
    </g>
  )
}

function Tent({ x, color }: { x: number; color: string }) {
  return (
    <g transform={`translate(${x} 241)`}>
      <path d="M-60-6V-68H60V-6Z" fill={cream} />
      <path d="M-48-18V-72H48V-18Z" fill="#4579a2"/>
      <path d="M-70-65Q-13-88 0-115Q13-88 70-65Z" fill={color} />
      <path d="M-29-65Q-5-90 0-115Q7-94 32-65Z" fill={cream} />
      <path d="M0-114v-32l32 10L0-127Z" fill={color} />
      {sequence(7).map(i => <path key={i} d={`M${-70+i*20}-65h20v7a10 10 0 0 1-20 0Z`} fill={i%2 ? cream : color}/>)}
      <rect x="-64" y="-24" width="128" height="22" fill={color} />
    </g>
  )
}

function Skyline() {
  return (
    <g stroke="#648db8" fill="#a3cfea" strokeWidth={2}>
      {sequence(52).map(i => {
        const height = 41 + ((i*357)%79)
        return (
          <g key={i} transform={`translate(${i*53-610} ${232-height})`}>
            <rect width="61" height={height} rx="2" />
            <rect x="7" y="-6" width="37" height="6" />
            <path d="M8 13h8m8 0h8m8 0h8M8 27h8m8 0h8m8 0h8M8 41h8m8 0h8m8 0h8"
              stroke="#d7eff8" strokeWidth="6"/>
          </g>
        )
      })}
    </g>
  )
}

function Sky() {
  return (
    <>
      <g className="clouds" stroke="#6da4d7" strokeWidth="2.5" fill="#fffdf3">
        {[[-15,98,1.3],[408,50,.72],[1020,87,1.33],[1372,48,.94]].map(([x,y,k],i) =>
          <g key={i} transform={`translate(${x} ${y}) scale(${k})`}>
            <path d="M-100 0Q-93-14-70-13Q-57-35-30-28C-18-69 45-61 47-18Q75-30 87 0Z"/>
            <path d="M-71 8h90m9 0h27"/>
          </g>
        )}
      </g>
      <g transform="translate(1165 43)">
        <g className="sun" stroke="#f8a237" strokeWidth="5">
          {sequence(12).map(i => <path key={i} d="M0-48v-9" transform={`rotate(${i*30})`}/>)}
          <circle r="36" fill="#ffdc51" />
          <path d="M-25-7q4-14 20-18" fill="none" stroke={cream} />
        </g>
      </g>
      <path d="M328 43q12 0 15 10 6-10 17-9m4-15q9 0 12 7 7-8 14-6m598 8q9 0 12 7 7-8 14-6"
        strokeWidth="4" fill="none" />
    </>
  )
}

export function Panorama() {
  return (
    <div className="panorama" aria-hidden="true">
      <svg viewBox="0 0 1440 300" stroke={ink} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
        <defs>
          <linearGradient id="led" x2="0" y2="1">
            <stop stopColor="#38397f" />
            <stop offset="1" stopColor="#9752cc" />
          </linearGradient>
        </defs>
        <Sky />
        <Skyline />
        <Wheel />
        <path d="M-1700 220H-10Q160 198 477 226T992 224T1455 221H3200V271H-1700Z" fill="#bce080" />
        <Tree x={35} y={238} scale={1.4} />
        <Tree x={120} y={248} scale={.8} color="#ffbe58" />
        <Tree x={368} y={242} scale={1.1} />
        <Tree x={432} y={245} scale={.8} color="#b4e470" />
        <Tree x={1005} y={242} scale={1.1} color="#b4e470" />
        <Tree x={1047} y={248} scale={.73} />
        <Tree x={1412} y={237} scale={1.24} color="#ffa95e" />
        <Tent x={1162} color={red} />
        <Tent x={1306} color={sun} />
        <path d="M-1700 237H3200V305H-1700Z" fill="#ffe5ae" />
        <path d="M-1700 262H3200V284H-1700Z" fill="#93b3cc" />
        <path d="M-1700 272H3200M-1700 278H3200" strokeWidth="2" />
        <path d="M-1700 287H3200V304H-1700" stroke="none" fill="#f6bf8e" />
        <path d="M-1700 297H3200" strokeWidth="3" strokeDasharray="37 14 8 122" stroke="#fff2c7" />
        <Stage />
      </svg>
    </div>
  )
}
