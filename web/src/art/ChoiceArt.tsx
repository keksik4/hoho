import type { Mode } from '../logic.ts'
import type { Category } from '../preferences.ts'

export type ChoiceArtId = Mode | Category | 'idle'

const pine = '#169575'
const berry = '#ee4c59'
const gold = '#ffcb54'
const milk = '#fff9f1'
const star = 'M0-12 3.6-4 12-3 6 3 7 12 0 8-7 12-6 3-12-3-3.6-4Z'

export const choiceArtDetails = { pine, berry, gold, milk, star }

const drawings = {
  idle: <path d={star} fill={gold} transform="translate(36 30) scale(2)" strokeWidth="2" />,
  assist: <>
    <path d="M6 25Q6 13 19 13H47Q60 13 60 25V38Q60 50 47 50H32L16 60 19 49Q6 48 6 37Z" fill={pine} />
    <path d={star} transform="translate(31 30) rotate(-8)" fill={gold} strokeWidth="3" />
    <path d="M14 30H16M46 35H49" stroke={milk} strokeWidth="3" />
    <path d="M40 12Q47 1 55 3Q65 5 66 18L61 20 56 13 54 18Z" fill={berry} strokeWidth="3" />
    <path d="M39 10Q49 10 57 15C61 18 58 24 54 22Q46 17 38 17C34 17 34 10 39 10Z" fill={milk} strokeWidth="3" />
    <circle cx="65" cy="21" r="4.5" fill={milk} strokeWidth="3" />
  </>,
  buy: <g transform="rotate(-8 36 34)">
    <path d="M22 23V17a13 13 0 0 1 26 0v6" strokeWidth="6" />
    <path d="M22 23V17a13 13 0 0 1 26 0v6" stroke={gold} strokeWidth="2.5" />
    <path d="M11 20H57L62 54Q62 60 56 60H14Q7 60 8 54Z" fill={pine} />
    <path d="M50 20 53 54 61 58M53 54H10" strokeWidth="2.8" />
    <path d={star} transform="translate(31 36) scale(.8)" fill={gold} />
    <path d="M55 8q5 9 10 10-7 2-10 9-1-6-9-9 7-3 9-10Z" fill="#fff1b1" strokeWidth="2.7" />
  </g>,
  transfer: <g transform="rotate(8 35 36)">
    <rect x="6" y="16" width="60" height="41" rx="8" fill={berry} />
    <path d="M7 28H65V36H7ZM23 16H31V57H23Z" fill={gold} />
    <path d="M27 29C2 4 2 38 27 33 53 36 55 4 27 29Z" fill={gold} />
    <path d="M21 29 15 26M34 28 39 24M45 47H55" stroke={milk} strokeWidth="3" />
    <rect x="22" y="26" width="10" height="10" rx="4" fill="#ffb238" />
  </g>,
  verify: <g transform="rotate(-16 36 32)">
    <path d="M6 14H65V25C57 25 57 39 65 39V51H6V39C14 39 14 25 6 25Z" fill={gold} />
    <path d="M45 15V50" strokeDasharray="3 6" />
    <path d={star} transform="translate(28 32)" fill={milk} strokeWidth="3" />
    <circle cx="54" cy="48" r="13" fill={pine} />
    <path d="M48 48 52 52 60 44" stroke={milk} />
  </g>,
  headphones: <>
    <path d="M11 40V29C11-2 61-2 61 29V40" strokeWidth="13" />
    <path d="M11 40V29C11-2 61-2 61 29V40" stroke={berry} strokeWidth="5" />
    <rect x="5" y="33" width="21" height="25" rx="9" fill={pine} />
    <rect x="46" y="33" width="21" height="25" rx="9" fill={pine} />
    <path d="M20 33V58M52 33V58" />
  </>,
  speaker: <g transform="rotate(8 36 32)">
    <rect x="15" y="4" width="42" height="56" rx="10" fill={gold} />
    <circle cx="36" cy="39" r="13" fill={berry} />
    <circle cx="36" cy="39" r="4" fill={milk} stroke="none" />
    <path d="M25 15H35M45 15H46" />
  </g>,
  reader: <g transform="rotate(-8 36 32)">
    <rect x="14" y="4" width="44" height="56" rx="6" fill={pine} />
    <path d="M21 12H51V47H21Z" fill={milk} strokeWidth="3" />
    <path d="M28 22H44M28 30H43M28 38H36M33 53H39" strokeWidth="3.5" />
  </g>,
  backpack: <>
    <path d="M28 13C28 0 44 0 44 13" />
    <path d="M12 52V32C12 3 60 3 60 32V52Q60 60 52 60H20Q12 60 12 52Z" fill={berry} />
    <rect x="21" y="33" width="30" height="21" rx="6" fill={gold} />
    <path d="M22 41H50M32 23H40" />
  </>,
  lamp: <>
    <path d="M17 56 29 35 13 12 44 9" strokeWidth="7" />
    <circle cx="14" cy="13" r="7" fill={gold} />
    <circle cx="29" cy="35" r="7" fill={gold} />
    <path d="M9 58H38" strokeWidth="7" />
    <g transform="translate(44 10) rotate(-23)">
      <circle cy="25" r="9" fill={gold} />
      <path d="M-9 4Q0-8 9 4L17 23H-17Z" fill={pine} />
    </g>
  </>,
}

export function ChoiceArt({ id, className = 'pref-art' }: { id: ChoiceArtId; className?: string }) {
  return <svg className={className} viewBox="0 0 72 64" aria-hidden="true" fill="none" stroke="#64172b"
    strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">{drawings[id]}</svg>
}
