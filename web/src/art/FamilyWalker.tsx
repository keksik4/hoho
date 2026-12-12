import { FamilyCoat, FamilyHead, FamilyScarf, Handbag, StoryBook, outfits } from '../FamilyFigure.tsx'
import type { Human, PortraitId } from '../FamilyFigure.tsx'
import { Arm, Leg } from './JourneyWalker.tsx'
import { Pet } from './FamilyWalkerPets.tsx'
import './FamilyWalker.css'

function Person({ person }: { person: Human }) {
  const { coat, shade, trim, scarf } = outfits[person]
  const wide = person === 'uncle' || person === 'dad'
  const shoe = person === 'add' ? shade : trim
  return <>
    <Leg near={false} shoe={shoe} />
    <Leg near shoe={shoe} />
    <g data-torso="">
      <g className="j-breathe">
        <g transform={wide ? 'scale(1.13 1)' : undefined}>
          <Arm near={false} shirt={shade} mitten={scarf} />
          <g className="ff-winter wj-scarf" fill={scarf}>
            <path d="M-21-99C-43-103-52-77-78-90L-81-76Q-60-62-23-85Z" />
            <path d="M-71-86l-2 12m9-10-2 11" stroke={trim} strokeWidth="3" />
            <path d="M-78-88l-5-2m4 8-6-2m5 7-5-1" strokeWidth="2.8" />
          </g>
          <FamilyCoat person={person} />
          <Arm near shirt={coat} mitten={scarf}>
            {person === 'grandma' && <g data-carry="book" transform="translate(9 -6) rotate(-17)">
              <StoryBook />
            </g>}
            {person === 'aunt' && <g data-carry="bag" transform="translate(0 28) scale(.8)">
              <Handbag />
            </g>}
          </Arm>
        </g>
        <g data-neck="">
          <g className="j-head">
            <g transform="translate(3 -139)"><FamilyHead person={person} walking /></g>
          </g>
          <FamilyScarf person={person} />
        </g>
      </g>
    </g>
  </>
}

export function Recipient({ person }: { person: PortraitId }) {
  const animal = person === 'cat' || person === 'dog'
  return <g className="j-partner j-family" data-guest={person} stroke="#233752" strokeWidth="3.7" fill="none">
    <ellipse rx={animal ? 76 : 59} ry="8" cy="2" fill="#52647f" opacity=".22" stroke="none" />
    <g className="j-response">{animal ? <Pet cat={person === 'cat'} /> : <Person person={person} />}</g>
  </g>
}
