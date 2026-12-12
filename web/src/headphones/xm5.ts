import { Group } from 'three'
import { attach, key, shell } from './geometry.ts'
import { band, channel, control, earpad, inscription, paint, pair, seat } from './parts.ts'

export function xm5() {
  const root = new Group()
  const skin = paint(0xccc8c1, 0xe6e1d8, 0xbcb7af, 0xcec9bf, 0x564f42, 0xc5ac78)
  skin.mesh.color.setHex(0x9b9080)
  const arc: [number, number, number] = [87, 122, -27]

  // Continuous padded wrap, narrow telescoping stems and a recessed hinge.
  band(root, skin.leather, arc, [
    [-65.8, 0, 1, 1, .34], [-65.3, 0, 5, 6, .68], [-63, 0, 5.9, 8.3, .92],
    [-60, 0, 6.4, 8.9], [-35, 0, 6.65, 9.18], [0, 0, 6.95, 9.35],
    [35, 0, 6.65, 9.18], [60, 0, 6.4, 8.9], [63, 0, 5.9, 8.3, .92],
    [65.3, 0, 5, 6, .68], [65.8, 0, 1, 1, .34],
  ], .81)
  pair(root, 48, -44, 32, (arm, cup, mirrored) => {
    band(arm, skin.trim, arc, [
      [63.6, 0, 4.7, 5.2, .35], [64.5, 0, 5.32, 7.39, .87],
      [65.8, 0, 4.96, 6.2], [66.1, 0, 4.8, 5.89, .77], [66.26, 0, 4.3, 5.5, .25],
      [66.42, 0, 4.1, 5.25, .6], [67.3, 0, 4.1, 5.31], [72.7, 0, 4.1, 5.31],
      [72.9, 0, 4.13, 5.24, .33], [73.1, 0, 4.53, 5.73, .8],
      [73.4, 0, 4.7, 5.86], [88.1, 0, 4.7, 5.86],
      [88.9, -.43, 4.32, 5.7, .93], [89.45, -.98, 3.68, 5.61, .81],
      [89.9, -1.4, 2.26, 5.4, .58], [90.15, -1.7, 0, 0, .45],
    ], .76)
    inscription(arm, arc, 82.4, 14.7, 4.75, 0xd5b16b, mirrored)
    channel(arm, arc, 60.5, -6.51, mirrored, mirrored ? 0xb14034 : 0x878278)
    earpad(cup, skin, 85.6, 105, 23.9, -.24)
    attach(cup, shell([
      [-.6, 0, 0, .17], [-.55, 39.5, 48.4, .27],
      [-.22, 40.1, 49.7, .35], [.21, 41.5, 51, .65],
      [.8, 42.2, 51.8, .91], [1.4, 42.7, 52.3], [2, 42.93, 52.54],
      [3, 42.97, 52.65], [5, 42.83, 52.45], [8, 42.38, 51.91],
      [11, 41.55, 50.84], [14, 40.34, 49.33], [17, 38.64, 47.15],
      [19.9, 36.52, 44.56], [22.38, 34.2, 41.73], [24.5, 31.7, 38.41],
      [26.3, 28.84, 34.15], [27.13, 27.1, 31.86], [27.2, 26.77, 31.53, .85],
      [27.28, 26.65, 31.41, .93], [27.29, 0, 0],
    ], 96, -.24), skin.shell)
    attach(cup, shell([
      [27.19, 26.77, 31.54, .77], [27.31, 26.59, 31.28], [27.45, 24.7, 29.1],
      [27.67, 19.2, 22.67], [27.84, 12, 14.2], [27.94, 5, 6], [27.96, 0, 0],
    ], 96, -.24), skin.cap)
    key(cup, skin.gap, [12.4, 8.8, 6], [0, 39.55, 21.3], 2.7)
    key(cup, skin.trim, [10.7, 7.3, 6.8], [0, 39.2, 21.6], 2.7)
    const buttons = (a: number) => seat(cup, a, [10, 41.85, 51.2], -.24, 72)
    if (mirrored) {
      control(buttons(168), skin, 8.2, 3, 'port')
    } else {
      control(buttons(168), skin, 3.8, 3.8, 'port')
      control(buttons(-166), skin, 8.3, 3, 'NC/AMB')
      control(buttons(-152), skin, 6.5, 3, 'power')
    }
    for (const a of [-117, -83, 66]) {
      key(seat(cup, a, [8, 42.38, 51.91], -.24, 76), skin.gap, [6.8, 1.15, 1], [0, 0, -.32], .49)
    }
  })
  return root
}
