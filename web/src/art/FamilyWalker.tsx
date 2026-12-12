import { FamilyCoat, FamilyHead, FamilyScarf, Handbag, StoryBook, outfits } from '../FamilyFigure.tsx'
import type { Human, PortraitId } from '../FamilyFigure.tsx'
import { Arm, bindWalker, Leg, stride } from './JourneyWalker.tsx'
import { bindPet, Pet } from './FamilyWalkerPets.tsx'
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

export function FamilyWalker({ person }: { person: PortraitId }) {
  const animal = person === 'cat' || person === 'dog'
  return <g className="j-lead j-family" data-family-walker={person} stroke="#233752" strokeWidth="3.7" fill="none">
    <ellipse rx={animal ? 76 : 59} ry="8" cy="2" fill="#52647f" opacity=".22" stroke="none" />
    <g className="j-response">{animal ? <Pet cat={person === 'cat'} /> : <Person person={person} />}</g>
  </g>
}

// Keep the same ankle positions and ground speed as Max. Hair and accessories
// follow the step at a slight delay, including the last footfall on arrival.
export function bindFamilyWalker(root: SVGGElement) {
  const pet = root.querySelector<SVGGElement>('[data-pet]')
  if (pet) return bindPet(pet)
  const walk = bindWalker(root)
  const hair = root.querySelector('.ff-hair')!
  const waves = root.querySelector('.ff-waves')
  const bun = root.querySelector('.ff-bun')
  const pom = root.querySelector('.ff-pom')
  const face = root.querySelector('.ff-features')!
  return (distance: number, weight: number) => {
    walk(distance, weight)
    const phase = 2 * Math.PI * distance / stride
    const sway = Math.sin(phase - .38) * weight
    const bounce = Math.cos(phase * 2 - .7) * weight
    hair.setAttribute('transform', `translate(0 ${bounce * 1.4}) rotate(${sway * 2.8})`)
    waves?.setAttribute('transform', `rotate(${(6 + Math.sin(phase - .8) * 5) * weight} 0 -12)`)
    bun?.setAttribute('transform', `translate(${sway * 2.9} ${bounce * 3.7})`)
    pom?.setAttribute('transform', `translate(${sway * 2} ${bounce * 4})`)
    face.setAttribute('transform', `translate(${6 + 5 * weight} 0) scale(${.94 - .08 * weight} 1)`)
  }
}
