import { useId } from 'react'
import './season.css'

function WinterCap() {
  return (
    <svg className="season-cap" viewBox="0 0 32 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M4 17C7 8 11 2 17 2c5 0 9 4 11 10l-3 2-5-5 2 8Z" fill="#CF2443" />
      <path d="M20 9c-2-2-4-2-6 0 3 0 4 3 4 8h4Z" fill="#921831" />
      <g fill="#FFFCF5" stroke="#D3B582" strokeWidth="1.25">
        <path d="M4 15a41 41 0 0 1 18 0c3 .7 2.6 6.8-.9 6.2a47 47 0 0 0-16.2 0C1.4 21.8 1 15.7 4 15Z" />
        <circle cx="27" cy="13" r="3.5" />
      </g>
    </svg>
  )
}

export function Brand() {
  return (
    <>
      <span className="season-mark" aria-hidden="true" />
      <span className="season-name">s<span className="season-accent">HoHo<WinterCap /></span>p<span className="maker">by <b>MM</b></span></span>
    </>
  )
}

// Reuse the same drawing at two scales without per-flake timers.
function Crystals() {
  const id = useId()
  return (
    <svg className="season-crystals" focusable="false">
      <defs>
        <path id={id + '-branch'} d="M0-10V10M-3-8l3 3 3-3M-3 8l3-3 3 3" />
        <g id={id + '-crystal'} fill="none" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
          <use href={'#' + id + '-branch'} />
          <use href={'#' + id + '-branch'} transform="rotate(60)" />
          <use href={'#' + id + '-branch'} transform="rotate(120)" />
        </g>
        <g id={id + '-flakes'}>
          <use href={'#' + id + '-crystal'} transform="translate(34 136) rotate(13) scale(1.18)" />
          <use href={'#' + id + '-crystal'} transform="translate(72 314) rotate(37) scale(.65)" />
          <use href={'#' + id + '-crystal'} transform="translate(175 343) rotate(35) scale(.95)" />
          <use href={'#' + id + '-crystal'} transform="translate(318 49) rotate(8) scale(1.36)" />
          <use href={'#' + id + '-crystal'} transform="translate(421 231) rotate(26) scale(.86)" />
          <use href={'#' + id + '-crystal'} transform="translate(570 372) rotate(51) scale(1.04)" />
        </g>
        <pattern id={id + '-drift'} width="610" height="410" patternUnits="userSpaceOnUse" patternTransform="skewY(-6)">
          <use href={'#' + id + '-flakes'} stroke="#B26E28" />
        </pattern>
        <pattern id={id + '-dust'} width="610" height="410" patternUnits="userSpaceOnUse" patternTransform="translate(117 47) skewY(11) scale(.5)">
          <use href={'#' + id + '-flakes'} stroke="#B31F3D" />
        </pattern>
      </defs>
      <rect className="season-far" fill={'url(#' + id + '-dust)'} />
      <rect className="season-near" fill={'url(#' + id + '-drift)'} />
    </svg>
  )
}

export function Snow({ paused }: { paused: boolean }) {
  return (
    <div className="season-snow" data-paused={paused} aria-hidden="true">
      <Crystals />
    </div>
  )
}
