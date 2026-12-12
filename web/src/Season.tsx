import { useId } from 'react'
import './season.css'

function WinterCap() {
  return (
    <svg className="season-cap" viewBox="0 0 32 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M4 17C7 8 11 2 17 2c5 0 9 4 11 10l-3 2-5-5 2 8Z" fill="#DC2946" />
      <path d="M20 9c-2-2-4-2-6 0 3 0 4 3 4 8h4Z" fill="#A61637" />
      <g fill="#FFF" stroke="#BDCCE3" strokeWidth="1.25">
        <path d="M4 15a41 41 0 0 1 18 0c3 .7 2.6 6.8-.9 6.2a47 47 0 0 0-16.2 0C1.4 21.8 1 15.7 4 15Z" />
        <circle cx="27" cy="13" r="3.5" />
      </g>
    </svg>
  )
}

export function Brand() {
  return (
    <>
      <img className="season-mark" src="/safe-shohop.svg" width="38" height="38" alt="" />
      <span className="season-name">safe s<span className="season-accent">HoHo<WinterCap /></span>p</span>
    </>
  )
}

// Two seamless patterns move independently. No timers or per-flake updates.
export function Snow({ paused }: { paused: boolean }) {
  const id = useId()
  return (
    <svg className="season-snow" data-paused={paused} aria-hidden="true" focusable="false">
      <defs>
        <path id={id + '-branch'} d="M0-10V10M-3-8l3 3 3-3M-3 8l3-3 3 3" />
        <g id={id + '-crystal'} fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
          <use href={'#' + id + '-branch'} />
          <use href={'#' + id + '-branch'} transform="rotate(60)" />
          <use href={'#' + id + '-branch'} transform="rotate(120)" />
        </g>
        <pattern id={id + '-drift'} width="610" height="410" patternUnits="userSpaceOnUse" patternTransform="skewY(-6)">
          <use href={'#' + id + '-crystal'} transform="translate(38 136) rotate(13) scale(.85)" />
          <use href={'#' + id + '-crystal'} transform="translate(175 343) rotate(35) scale(.68)" />
          <use href={'#' + id + '-crystal'} transform="translate(318 49) rotate(8)" />
          <use href={'#' + id + '-crystal'} transform="translate(421 231) rotate(26) scale(.63)" />
          <use href={'#' + id + '-crystal'} transform="translate(570 372) rotate(51) scale(.92)" />
        </pattern>
        <pattern id={id + '-dust'} href={'#' + id + '-drift'} patternTransform="translate(117 47) skewY(11) scale(.5)" />
      </defs>
      <rect className="season-far" fill={'url(#' + id + '-dust)'} />
      <rect className="season-near" fill={'url(#' + id + '-drift)'} />
    </svg>
  )
}
