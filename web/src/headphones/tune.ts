import { ExtrudeGeometry, Group, Path, Shape } from 'three'
import { attach, key, rad, shaped, shell, sweep } from './geometry.ts'
import { band, control, earpad, paint, pair, seat } from './parts.ts'

// A single, flared injection-moulded yoke. The outer contour blends the
// round driver surround into the straight folding arm above it.
function fork() {
  const { abs, sin, cos, sqrt, min, max } = Math
  return sweep(128, 40, (a, i) => {
    const t = (i - 64) * 1.5 * rad
    const stem = min(65 / max(.01, cos(t)), 11.6 / max(.01, abs(sin(t))))
    const shoulder = max(0, 1 - abs(stem - 37.2) / 12)
    const outer = max(37.2, stem) + 3 * shoulder ** 2
    const end = min(i, 128 - i)
    const round = end < 2 ? sqrt(1 - ((2 - end) / 2) ** 2) : 1
    const radius = 29 + (outer - 29) * .5 * (1 + round * shaped(cos(a), .45))
    const d = min(8.2, radius - 29)
    const front = 26.55 - d * (.32 + .078 * d - .49 * cos(t) ** 2)
      - max(0, radius - 37.2) * .57
    const z = front - 2.45 * (1 + round * shaped(sin(a), .32))
    return [sin(t) * radius, cos(t) * radius - 2, z, .84 + .16 * abs(sin(a))]
  })
}

function badge() {
  const j = new Shape()
  j.moveTo(4.66, 12.5)
  j.lineTo(7.5, 12.5)
  j.lineTo(7.5, 3.1)
  j.bezierCurveTo(7.5, -.8, .05, -.8, .05, 3.1)
  j.lineTo(.05, 4.65)
  j.lineTo(2.94, 4.65)
  j.lineTo(2.94, 2.84)
  j.bezierCurveTo(2.94, 1.66, 4.66, 1.66, 4.66, 2.84)
  j.closePath()
  const b = new Shape()
  b.moveTo(8.65, 12.5)
  b.lineTo(13.35, 12.5)
  b.quadraticCurveTo(16.02, 12.5, 16.02, 9.91)
  b.lineTo(16.02, 8.15)
  b.quadraticCurveTo(16.02, 6.7, 14.6, 6.3)
  b.quadraticCurveTo(16.18, 5.94, 16.18, 4.37)
  b.lineTo(16.18, 2.65)
  b.quadraticCurveTo(16.18, .2, 13.46, .2)
  b.lineTo(8.65, .2)
  b.closePath()
  for (const y of [2.28, 7.31]) {
    const hole = new Path()
    hole.moveTo(11.5, y)
    hole.lineTo(11.5, y + 3.12)
    hole.lineTo(12.45, y + 3.12)
    hole.quadraticCurveTo(13.2, y + 3.12, 13.2, y + 2.35)
    hole.lineTo(13.2, y + .72)
    hole.quadraticCurveTo(13.2, y, 12.45, y)
    hole.closePath()
    b.holes.push(hole)
  }
  const l = new Shape()
  l.moveTo(17.37, 12.5)
  l.lineTo(20.24, 12.5)
  l.lineTo(20.24, 2.61)
  l.lineTo(23.37, 2.61)
  l.lineTo(23.37, .2)
  l.lineTo(17.37, .2)
  l.closePath()
  const sign = new Shape()
  sign.moveTo(-.08, 12.55)
  sign.lineTo(3.88, 12.55)
  sign.lineTo(1.9, 8.29)
  sign.closePath()
  const dot = new Shape()
  dot.absarc(1.9, 6.65, 1.12, 0, Math.PI * 2)
  const relief = new ExtrudeGeometry([j, b, l, sign, dot], {
    depth: .14, bevelEnabled: true, bevelSize: .065, bevelThickness: .075, bevelSegments: 2, curveSegments: 5,
  })
  relief.translate(-11.63, -6.31, 0)
  return relief
}

export function tune() {
  const root = new Group()
  const skin = paint(0x22252c, 0x282b32, 0x181a20, 0x272a31, 0x080a10, 0x70747e)
  const arc: [number, number, number] = [83, 112, -13]
  const logo = badge()
  skin.metal.roughness = .24
  band(root, skin.shell, arc, [
    [-53.75, .1, 0, 0, .35], [-53.2, .1, 3.98, 11.75], [-43, .5, 3.8, 11.8],
    [0, 1.64, 2.46, 11.9], [43, .5, 3.8, 11.8], [53.2, .1, 3.98, 11.75],
    [53.75, .1, 0, 0, .35],
  ], .54)
  band(root, skin.leather, arc, [
    [-51, -2.52, .2, .6, .39], [-49, -3.76, 2.2, 8.36, .86], [-44, -4.23, 3.1, 10.83],
    [-25, -4.52, 4.17, 11.25], [0, -4.81, 4.3, 11.25],
    [25, -4.52, 4.17, 11.25], [44, -4.23, 3.1, 10.83], [49, -3.76, 2.2, 8.36, .86],
    [51, -2.52, .2, .6, .39],
  ], .57)
  pair(root, 50, -45, 28, (arm, cup, mirrored) => {
    band(arm, skin.trim, arc, [
      [53.1, 0, 3.2, 11.14, .48], [53.6, 0, 3.7, 11.45, .6],
      [53.75, 0, 4.18, 11.78], [66.12, 0, 4.19, 11.84],
      [66.39, 0, 3.91, 11.58, .48], [66.68, 0, 3.87, 11.54, .58],
      [66.87, 0, 4.14, 11.84], [76.54, 0, 4.06, 11.8],
      [76.7, 0, 3.75, 11.58, .76], [77.05, 0, 3.1, 11.14, .24],
      [77.2, 0, 0, 0, .2],
    ], .36)
    key(arm, skin.gap, [6.8, 8.5, 20.7], [81.7, 9.5, 0], 1.65)
    earpad(cup, skin, 79.5, 96, 23.8, -.12)
    attach(cup, shell([
      [-.45, 0, 0, .25], [-.42, 35, 44, .36], [-.28, 38.3, 46, .7],
      [.16, 39.05, 46.7], [.64, 39.28, 46.98], [1.73, 39.48, 47.15],
      [2.1, 39.4, 47.06, .48], [2.38, 39.23, 46.98, .36], [2.65, 39.5, 47.2],
      [4.1, 39.68, 47.36], [7, 39.58, 47.14], [10, 39.11, 46.35],
      [13, 38.42, 44.65], [16, 37.08, 42.24], [18.5, 35.6, 39.9, .93],
      [20.4, 34.18, 37.67, .81], [22.1, 32.7, 35, .76, -.6],
      [23.38, 31.18, 32.4, .58, -1.4], [24.12, 29.76, 30, .32, -2],
      [24.38, 28.8, 28.8, .2, -2], [24.39, 0, 0, .24, -2],
    ], 88, -.12), skin.shell)
    attach(cup, fork(), skin.trim)
    attach(cup, shell([
      [23.6, 28.53, 28.53, .2], [24.2, 28.52, 28.52, .33], [24.87, 28.4, 28.4, .64],
      [25.48, 28.15, 28.15, .95], [25.91, 27.76, 27.76], [26.31, 27.15, 27.15],
      [26.74, 26.13, 26.13], [27.23, 23.7, 23.7], [27.54, 20.8, 20.8],
      [27.66, 17.4, 17.4], [27.7, 14, 14], [27.7, 0, 0],
    ], 88), skin.cap, 0, -2)
    const stamp = attach(cup, logo, skin.metal, 0, -2, 27.745)
    stamp.scale.set(mirrored ? -1.06 : 1.06, 1.06, 1)
    if (mirrored) {
      control(seat(cup, 143, [10, 39.11, 46.35], -.12, 75), skin, 8.15, 3.2, 'port')
    } else {
      const buttons = (a: number) => seat(cup, a, [20.4, 34.18, 37.67], -.12, 47)
      control(buttons(-110), skin, 7.35, 3.84, '+')
      control(buttons(-124), skin, 7.35, 3.84, 'play')
      control(buttons(-138), skin, 7.35, 3.84, '−')
      control(buttons(-156), skin, 4.2, 4.2, 'port')
      control(buttons(-175), skin, 7.5, 3.9, 'power')
    }
  })
  return root
}
