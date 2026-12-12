import { UserRoundPlus } from 'lucide-react'
import './family-portrait.css'

const positions = ['ola', 'mom', 'dad', 'grandma', 'uncle', 'aunt', 'dog', 'grandpa'] as const
export type PortraitId = typeof positions[number] | 'add'

/** One shared, transparent sprite for all small portraits and a no-WebGL alternative. */
export function FamilyPortrait({ person }: { person: PortraitId }) {
  if (person === 'add') return <span className="family-portrait is-guest" aria-hidden><UserRoundPlus /></span>
  const n = positions.indexOf(person)
  return <span className="family-portrait" aria-hidden style={{
    backgroundPosition: String((n % 4) * 100 / 3) + '% ' + (n < 4 ? '0%' : '100%'),
  }} />
}
