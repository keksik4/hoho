import { Group } from 'three'
import { attach, key, mix, rad, shaped, shell, sweep, type Profile } from './geometry.ts'
import { band, channel, control, earpad, inscription, mic, paint, pair, seat } from './parts.ts'

const curvature: Profile[] = [
  [4.6, 39.2, 48.6], [7, 39.12, 48.25],
  [10, 38.65, 47.4], [13, 37.97, 45.6], [15, 37.2, 43.9], [17, 36.42, 41.9],
  [19, 35.2, 39.45, .92], [21, 33.65, 36.7, .91, -.5],
  [22.8, 32, 34, .86, -1.2], [23.9, 30.8, 31.7, .8, -1.65],
  [24, 30.3, 30.8, .39, -1.8],
]

// Interpolate the depth of the shell between its elliptical cross sections.
// The swivel must sit flush where the circular face gives way to the oval.
function depthAt(x: number, y: number) {
  const c = Math.cos(-.1), s = Math.sin(-.1)
  let prev = 4.6, distance = 0
  for (const [z, rx, ry, , y0 = 0] of curvature) {
    const dy = y - y0
    const d = Math.hypot((c * x + s * dy) / rx, (c * dy - s * x) / ry)
    if (d >= 1) return mix(prev, z, (1 - distance) / (d - distance))
    distance = d
    prev = z
  }
  return prev
}

function yoke(edge: number) {
  const { sin, cos, abs, sqrt, min } = Math
  return sweep(64, 24, (a, i) => {
    const theta = (-82 + i * 194 / 64) * rad
    const width = 3.6 + 1.52 * cos(theta)
    const end = min(i, 64 - i)
    const round = end < 3 ? sqrt(1 - ((3 - end) / 3) ** 2) : 1
    const r = 30.92 + width + (width + edge * (1 - .5 * sin(theta) ** 2)) * shaped(cos(a), .38) * round
    const x = sin(theta) * r, y = cos(theta) * r - 1.8
    const z = depthAt(x, y) + .2 - 1.06 * shaped(sin(a), .41) * round
    const seam = .34 * abs(cos(a)) + .18 * (1 - round)
    return [x, y, z, 1 - seam]
  })
}

export function ch720() {
  const root = new Group()
  const skin = paint(0x385673, 0x425d76, 0x284568, 0x3c5873, 0x091520, 0x65707d)
  const arc: [number, number, number] = [83.8, 116, -18]
  const surround = yoke(.58), swivel = yoke(0)
  band(root, skin.shell, arc, [
    [-47.3, .7, 0, 0, .28], [-47.2, .7, 2.45, 10.1, .6], [-46.96, .7, 2.8, 10.55],
    [-44, .7, 2.8, 10.6], [0, .9, 2.6, 10.35], [44, .7, 2.8, 10.6],
    [46.96, .7, 2.8, 10.55], [47.2, .7, 2.45, 10.1, .6], [47.3, .7, 0, 0, .28],
  ])
  band(root, skin.leather, arc, [
    [-46.9, -3, .1, .5, .21], [-45, -3.4, 2, 9.3, .55], [-42, -4.4, 3.25, 10.25],
    [-32, -4.8, 3.9, 10.25], [0, -4.9, 4.1, 10.2], [32, -4.8, 3.9, 10.25],
    [42, -4.4, 3.25, 10.25], [45, -3.4, 2, 9.3, .55], [46.9, -3, .1, .5, .21],
  ], .78)

  pair(root, 48, -44, 34, (arm, cup, mirrored) => {
    band(arm, skin.shell, arc, [
      [44.8, -3.4, 0, 0, .25], [45.55, -2.3, 3.45, 9.5, .44],
      [46.7, -1.32, 4.25, 10.2, .73], [47.23, -1.32, 4.15, 10.1, .35],
      [47.43, -1.35, 4.83, 10.6, .96], [52.7, -1.35, 4.83, 10.6],
      [52.86, -1.35, 4.5, 10.2, .35], [53.05, -1.35, 4.5, 10.2, .4],
      [53.2, -1.35, 4.83, 10.6], [72, -1.35, 4.83, 10.6],
      [84, -1.35, 4.83, 10.6], [85, -1.35, 4.83, 10.4],
      [86, -1.35, 4.8, 9.8], [87, -1.35, 4.7, 8.6], [88, -1.35, 4.56, 6.83],
      [88.8, -1.35, 4.21, 4.6, .95], [89.3, -1.35, 3.85, 2.3, .74],
      [89.48, -1.35, .1, 0, .5],
    ], .36)
    inscription(arm, arc, 77.5, 21.85, 3.51, 0xc3cdd5, mirrored)
    channel(arm, arc, 76.6, -6.31, mirrored, 0x66849a)
    earpad(cup, skin, 79, 99, 24, -.1)
    attach(cup, shell([
      [-.6, 0, 0, .2], [-.6, 35, 44, .18], [-.3, 37, 46, .22],
      [.1, 38.3, 47.6, .34], [.55, 38.9, 48.4, .94], [1.4, 39.05, 48.54],
      [2.4, 39.05, 48.55], [2.75, 38.93, 48.46, .92],
      [2.93, 38.55, 48.15, .41], [3.26, 38.64, 48.25, .48],
      [3.52, 39.07, 48.5, .95], ...curvature, [24, 0, 0, .26, -1.8],
    ], 88, -.1), skin.shell)
    attach(cup, shell([
      [22.6, 29.5, 29.5, .4], [23.5, 30.1, 30.1, .6], [24.4, 30.33, 30.33, .85],
      [24.9, 30.27, 30.27], [25.13, 30.03, 30.03], [25.24, 29.6, 29.6],
      [25.28, 27, 27], [25.34, 19, 19], [25.4, 10, 10], [25.42, 0, 0],
    ], 96), skin.cap, 0, -1.8)
    attach(cup, surround, skin.gap, 0, 0, -.68)
    attach(cup, swivel, skin.trim)
    key(cup, skin.gap, [17.4, 8.3, 7.7], [0, 40.7, 14.8], 3)
    key(cup, skin.trim, [16.4, 12, 6], [0, 42, 13.21], 2.92)
    mic(cup, skin, 0, 20.6, 25.32)
    const buttons = (a: number) => seat(cup, a, [21, 33.65, 36.7], -.1, 43, -.5)
    if (!mirrored) {
      control(buttons(125), skin, 6, 3, 'power')
      control(buttons(146), skin, 8, 3.3, 'port')
      control(buttons(166), skin, 4, 4, 'port')
      key(buttons(-93), skin.gap, [1.9, .8, 1], [0, 0, -.3], .4)
    } else {
      control(buttons(117), skin, 7.3, 3.45, '+')
      control(buttons(132), skin, 7.3, 3.45, 'play')
      control(buttons(147), skin, 7.3, 3.45, '−')
      control(buttons(171), skin, 10, 3.45, 'NC/AMB')
    }
  })
  return root
}
