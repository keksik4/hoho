import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshStandardMaterial,
  PlaneGeometry, SRGBColorSpace, type Material, type Object3D,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const { PI, sin, cos, abs, sign, pow } = Math
export const rad = PI / 180
export const shaped = (value: number, exponent: number) => sign(value) * pow(abs(value), exponent)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function attach(
  parent: Object3D, geometry: BufferGeometry, material: Material,
  x = 0, y = 0, z = 0,
) {
  if (material.vertexColors && !geometry.hasAttribute('color')) {
    geometry.setAttribute('color', new Float32BufferAttribute(
      new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3,
    ))
  }
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

// A continuous, closed cross-section swept along an open path. The fourth
// component shades cavities, creases and seams independently of the lights.
type Vertex = [x: number, y: number, z: number, occlusion?: number]

export function sweep(
  sections: number, sides: number, point: (angle: number, step: number) => Vertex,
) {
  const positions = [], colors = [], indices = []
  for (let i = 0; i <= sections; i++) {
    for (let j = 0; j < sides; j++) {
      const [x, y, z, ao = 1] = point(j * 2 * PI / sides, i)
      positions.push(x, y, z)
      colors.push(ao, ao, ao)
      if (i === sections) continue
      const a = i * sides + j
      const b = i * sides + (j + 1) % sides
      indices.push(a, a + sides, b, b, a + sides, b + sides)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

// Profiles use millimetres. Positive z points out of the earcup.
export type Profile = [z: number, radiusX: number, radiusY: number, shade?: number, offsetY?: number]

export function shell(rows: Profile[], sides = 80, turn = 0) {
  return sweep(rows.length - 1, sides, (a, i) => {
    const [z, rx, ry, shade, y0 = 0] = rows[i]!
    const x = sin(a) * rx, y = cos(a) * ry
    return [x * cos(turn) - y * sin(turn), y0 + y * cos(turn) + x * sin(turn), z, shade]
  })
}

export function pad(width: number, height: number, depth: number, turn = 0) {
  const profile: Profile[] = [
    [-.14, 19, 28, .07], [-.33, 22, 32, .11],
    [-.43, 26, 36, .44], [-.6, 32, 42, .83], [-.7, 37, 47, .56],
    [-1.4, 38.2, 48.3, .64], [-2.4, 38.9, 49.1, .9],
    [-3, 39, 49.2], [-3.35, 38.85, 49.1, .68], [-3.65, 38.45, 48.8, .48],
    [-4.3, 39.05, 49.3, .82], [-5.6, 39.55, 49.65],
    [-8, 39.9, 49.9], [-11, 40, 50], [-14.3, 39.75, 49.7], [-17, 39.2, 49.1],
    [-19, 38.2, 47.9], [-20.7, 36.8, 46.5], [-22, 35, 44.7],
    [-22.9, 33, 42.8], [-23.35, 30.7, 40.2], [-23.3, 28.2, 37.6],
    [-22.8, 26.1, 35.2, .92], [-21.8, 24.2, 33.25, .79], [-20.4, 22.8, 31.7, .67],
    [-18.4, 21.7, 30.4, .52], [-15.6, 21, 29.5, .4],
    [-12.7, 20.6, 29.1, .26], [-8, 20.4, 28.8, .2], [-5, 20.4, 28.8, .1],
    [-2, 20.3, 28.8, .06], [-.14, 19, 28, .05],
  ]
  profile.reverse()
  // Compression folds radiate from the retaining seam and fade into the cushion.
  return sweep(profile.length - 1, 160, (theta, i) => {
    const [z, rx, ry, shade = 1] = profile[i]!
    const a = theta + .0038 * z + .016 * sin(11 * theta)
    const pucker = pow(.5 + .5 * sin(46 * a + 1.65 * cos(13 * a)), 5)
    const folds = (.5 + .4 * cos(17 * a)) * pucker + .33 * sin(23 * a + 1)
    const falloff = Math.exp(-(((z + 6) / 8) ** 2))
    const wrinkle = folds * falloff
    const stretch = .12 * sin(5 * theta) - .46 * wrinkle
    const x = (rx + stretch) * width / 80 * sin(theta)
    const y = (ry + stretch) * height / 100 * cos(theta)
    const pressed = .28 * sin(theta * 3) + .13 * sin(7 * theta)
    return [
      x * cos(turn) - y * sin(turn), y * cos(turn) + x * sin(turn),
      z * (depth + pressed) / 23.35, shade * (1 - .12 * wrinkle),
    ]
  })
}

export function key(
  parent: Object3D, material: Material, size: [number, number, number],
  position: [number, number, number], radius: number,
) {
  return attach(parent, new RoundedBoxGeometry(...size, 2, radius), material, ...position)
}

export function graphic(
  parent: Object3D, width: number, height: number, color: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(512, Math.max(64, Math.ceil(width * 16)))
  canvas.height = Math.round(canvas.width * height / width)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#fff'
  ctx.scale(canvas.width / width, canvas.height / height)
  paint(ctx)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const material = new MeshStandardMaterial({
    map, color, transparent: true, depthWrite: false, roughness: .48, metalness: .32,
    polygonOffset: true, polygonOffsetFactor: -1,
  })
  return attach(parent, new PlaneGeometry(width, height, 16, 1), material)
}
