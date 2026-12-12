import { FamilyFigure, type PortraitId } from './FamilyFigure.tsx'
import './family-portrait.css'

export type { PortraitId }

export function FamilyPortrait({ person }: { person: PortraitId }) {
  return <span className="family-portrait" aria-hidden><FamilyFigure person={person} mode="portrait" /></span>
}
