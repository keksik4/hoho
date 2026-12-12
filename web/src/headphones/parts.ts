import { Group, MeshStandardMaterial, type Object3D } from 'three'
import { attach, graphic, key, mix, pad, rad, shaped, shell, sweep } from './geometry.ts'

function finish(color: number, roughness: number, metalness = .04, grain = .17) {
  const material = new MeshStandardMaterial({ color, roughness, metalness, vertexColors: true })
  // Fine, object-space grain moves with the moulded plastic. Fade it below
  // pixel size to keep rotations clean on small or low-resolution screens.
  material.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: grain }
    shader.vertexShader = 'varying vec3 surface;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n surface = position;')
    shader.fragmentShader = 'varying vec3 surface; uniform float grain;\n' + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 p = fract(surface * vec3(13.71, 5.57, 14.19));
        p += dot(p, p.yzx + 33.33);
        vec3 noise = fract((p.xxy + p.yzz) * p.zyx) - .5;
        float detail = grain / (1. + 2. * length(fwidth(surface)));
        diffuseColor.rgb *= 1. + noise.x * detail;
        normal = normalize(normal + noise * (.38 * detail));
      `)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.directSpecular *= vColor.r;
        reflectedLight.indirectSpecular *= vColor.r;
      `)
  }
  return material
}

export function paint(body: number, cap: number, leather: number, trim: number, gap: number, metal: number) {
  return {
    shell: finish(body, .59), cap: finish(cap, .65), leather: finish(leather, .5, .02, .26),
    trim: finish(trim, .49, .08), gap: finish(gap, .78), metal: finish(metal, .38, .68),
    dark: finish(0x030711, .86), mesh: finish(0x172636, .89, .04, .54),
  }
}

export type Finishes = ReturnType<typeof paint>

export function earpad(
  parent: Object3D, skin: Finishes, w: number, h: number, depth: number, turn = 0,
) {
  attach(parent, pad(w, h, depth, turn), skin.leather)
  attach(parent, shell([
    [-2.7, 0, 0, .28], [-2.6, 12, 14, .29], [-2.4, w * .23, h * .26, .19],
    [-2, w * .27, h * .31, .06], [0, w * .36, h * .4, .04],
  ], 64, turn), skin.mesh)
}

type Arc = [rx: number, ry: number, y: number]
type Band = [angle: number, offset: number, thickness: number, halfWidth: number, shade?: number]

const { sin, cos, hypot, max, abs } = Math

function along([rx, ry, y]: Arc, a: number, depth: number) {
  const x = ry * sin(a), ny = rx * cos(a)
  const scale = depth / hypot(x, ny)
  return [rx * sin(a) + scale * x, y + ry * cos(a) + scale * ny] as const
}

// The arms, sliding collar, suspension and cushions share one continuous arc.
export function band(parent: Object3D, material: MeshStandardMaterial, arc: Arc, rows: Band[], roundness = .42) {
  const points: Band[] = [rows[0]!]
  for (let i = 1; i < rows.length; i++) {
    const [a, d, h, w, shade = 1] = rows[i - 1]!
    const [b, depth, height, width, endShade = 1] = rows[i]!
    const steps = max(1, Math.ceil((b - a) / 2.4))
    for (let j = 1; j <= steps; j++) {
      const t = j / steps
      points.push([mix(a, b, t), mix(d, depth, t), mix(h, height, t), mix(w, width, t), mix(shade, endShade, t)])
    }
  }
  const geo = sweep(points.length - 1, 28, (theta, i) => {
    const [a, offset, thickness, halfWidth, ao = 1] = points[i]!
    const depth = offset + thickness * shaped(cos(theta), roundness)
    const [x, y] = along(arc, a * rad, depth)
    return [x, y, -halfWidth * shaped(sin(theta), roundness), ao * (cos(theta) < 0 ? .8 : 1)]
  })
  attach(parent, geo, material)
}

export function inscription(
  parent: Object3D, arc: Arc, angle: number, length: number, depth: number, color: number, mirrored: boolean,
) {
  const logo = graphic(parent, length, length * .215, color, ctx => {
    ctx.font = '900 30px "Times New Roman",serif'
    ctx.textBaseline = 'middle'
    ctx.scale(length / ctx.measureText('SONY').width, length * .009)
    if (mirrored) {
      ctx.translate(ctx.measureText('SONY').width, 0)
      ctx.scale(-1, 1)
    }
    ctx.fillText('SONY', 0, 13)
  })
  const geometry = logo.geometry
  const p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const [x, y] = along(arc, angle * rad - p.getX(i) / arc[1], depth)
    p.setXYZ(i, x, y, p.getY(i))
  }
  geometry.computeVertexNormals()
}

// A small channel identifier on the inner face of the band.
export function channel(parent: Object3D, arc: Arc, angle: number, depth: number, mirrored: boolean, color: number) {
  const marker = graphic(parent, 5, 5, color, ctx => {
    ctx.beginPath()
    ctx.lineWidth = .24
    ctx.arc(2.5, 2.5, 2.26, 0, Math.PI * 2)
    ctx.stroke()
    ctx.font = '700 3.2px Arial,sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(mirrored ? 'R' : 'L', 2.5, 3.61)
  })
  const [x, y] = along(arc, angle * rad, depth)
  marker.position.set(x, y, 0)
  marker.rotation.set(0, -Math.PI / 2, Math.atan2(arc[0] * cos(angle * rad), arc[1] * sin(angle * rad)), 'ZYX')
  if (mirrored) marker.scale.x = -1
}

// Position a switch flush to a rotated oval, including the component of
// the surface normal that differs from a radial direction on an ellipse.
export function seat(
  parent: Object3D, angle: number, section: [number, number, number],
  turn: number, tilt: number, offsetY = 0,
) {
  const edge = new Group()
  const a = angle * rad
  const [z, rx, ry] = section
  const sx = sin(a + turn) / rx, cy = cos(a + turn) / ry
  const radius = 1 / hypot(sx, cy) - .095
  const normal = Math.atan2(sx / rx, cy / ry) - turn
  edge.position.set(sin(a) * radius, cos(a) * radius + offsetY, z)
  edge.rotation.set(-tilt * rad, 0, -normal, 'ZXY')
  parent.add(edge)
  return edge
}

type Mark = 'port' | '+' | '−' | 'power' | 'play' | 'NC/AMB'

export function control(parent: Object3D, skin: Finishes, width: number, height: number, mark?: Mark) {
  const port = mark === 'port'
  attach(parent, stadium(width + .9, height + .8, 1.5), port ? skin.metal : skin.gap, 0, 0, .21)
  attach(parent, stadium(width, height, port ? .52 : 1.9),
    port ? skin.dark : skin.trim, 0, 0, port ? .32 : 1.35)
  if (port && width > height * 2) {
    key(parent, skin.metal, [width * .57, .55, .4], [0, 0, .18], .2)
  }
  if (!mark || port) return
  const color = skin.trim.color.r > .4 ? 0x4c4945 : 0x8795a4
  const print = graphic(parent, width, height, color, ctx => {
    ctx.translate(width * .5, height * .5)
    if (mark === 'power') {
      ctx.lineWidth = .22
      ctx.beginPath()
      ctx.arc(0, .12, .75, -.95, Math.PI + .95)
      ctx.moveTo(0, 0)
      ctx.lineTo(0, -.97)
      ctx.stroke()
    } else if (mark === 'play') {
      ctx.beginPath()
      ctx.moveTo(-.53, -.85)
      ctx.lineTo(.79, 0)
      ctx.lineTo(-.53, .85)
      ctx.fill()
    } else {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = mark === 'NC/AMB' ? '700 1.35px Arial' : '700 2.85px Arial'
      ctx.fillText(mark, 0, .1)
    }
  })
  print.position.z = 1.385
  parent.updateWorldMatrix(true, false)
  if (parent.matrixWorld.determinant() < 0) print.scale.x = -1
}

function stadium(width: number, height: number, depth: number) {
  const radius = Math.min(width, height) * .5
  const profile = [[-depth, .87], [-depth * .8, 1], [-.21, 1], [-.06, .94], [0, .84], [0, 0]] as const
  return sweep(profile.length - 1, 24, (a, i) => {
    const [z, r] = profile[i]!
    return [
      sin(a) * r * radius + Math.tanh(12 * sin(a)) * (width / 2 - radius),
      cos(a) * r * radius + Math.tanh(12 * cos(a)) * (height / 2 - radius), z,
    ]
  })
}

export function mic(parent: Object3D, skin: Finishes, x: number, y: number, z: number, angle = 0) {
  const vent = new Group()
  vent.position.set(x, y, z)
  vent.rotation.z = angle * rad
  parent.add(vent)
  attach(vent, stadium(4.5, 9.5, .5), skin.gap, 0, 0, .06)
  const grid = graphic(vent, 4, 9, 0x64717e, ctx => {
    for (let row = 0; row < 21; row++) {
      for (let col = 0; col < 9; col++) {
        const x = (col - 4 + .5 * (row % 2)) * .42, y = (row - 10) * .414
        if (hypot(x, max(abs(y) - 2.5, 0)) > 1.88) continue
        ctx.beginPath()
        ctx.arc(2 + x, 4.5 + y, .137, 0, 2 * Math.PI)
        ctx.fill()
      }
    }
  })
  grid.position.z = .1
}

export function pair(
  root: Group, x: number, y: number, tilt: number,
  make: (half: Group, cup: Group, mirrored: boolean) => void,
) {
  for (const sign of [-1, 1]) {
    const half = new Group()
    const cup = new Group()
    half.scale.x = sign
    cup.position.set(x, y, 0)
    cup.rotation.set(0, Math.PI / 2, -tilt * rad, 'ZYX')
    half.add(cup)
    root.add(half)
    make(half, cup, sign === -1)
  }
}
