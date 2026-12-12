import { FamilyFigure, type PortraitId } from './FamilyFigure.tsx'
import { familyName } from './familyLabels.ts'
import './family-guest.css'

type Props = { person: PortraitId; paused?: boolean; name?: string }

/** The guest travels with the active gift idea, never with an account identifier. */
export function FamilyGuest({ person, paused = false, name }: Props) {
  return <span className="family-guest" key={person} data-person={person}
    data-paused={paused} role={name ? 'img' : undefined} aria-label={name ? familyName({ person, name }) : undefined} aria-hidden={!name}>
    <FamilyFigure person={person} mode="shopping" />
  </span>
}
