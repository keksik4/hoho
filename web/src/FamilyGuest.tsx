import { FamilyPortrait, type PortraitId } from './FamilyPortrait.tsx'
import './family-guest.css'

type Props = { person: PortraitId; paused?: boolean; name?: string }

/** The guest travels with the active gift idea, never with an account identifier. */
export function FamilyGuest({ person, paused = false, name }: Props) {
  return <span className="family-guest" key={person} data-person={person}
    data-paused={paused} role={name ? 'img' : undefined} aria-label={name} aria-hidden={!name}>
    <FamilyPortrait person={person} />
    {person === 'dog' && <svg viewBox="0 0 64 28" className="family-treat" aria-hidden>
      <path d="M14 7C11-2 0 1 2 9a7 7 0 0 0 4 5c-10 7 2 18 8 8l36-1c8 11 18-3 8-7 10-6 0-19-8-8z"
        fill="#fff3d4" stroke="#98552b" strokeWidth="2" strokeLinejoin="round"/>
      <path d="M12 19h40" stroke="#f8d499" strokeWidth="3" strokeLinecap="round" />
    </svg>}
  </span>
}
