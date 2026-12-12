import {
  CanvasTexture, DataTexture, DirectionalLight, EquirectangularReflectionMapping, FloatType,
  Group, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, RGBAFormat, Scene, Vector3, WebGLRenderer,
} from 'three'

// Low-resolution high-dynamic-range environment made of studio light panels.
// Illuminates matte surfaces and leaves soft rectangular reflections on the trim.
function softboxes() {
  const size = 128
  const pixels = new Float32Array(size * size * 8)
  const { cos, sin, abs, PI } = Math
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size * 2; i++) {
      const u = (i / (2 * size) - .5) * 2 * PI
      const v = (j / size - .5) * PI
      const x = cos(u) * cos(v), y = sin(v), z = sin(u) * cos(v)
      const index = (j * size * 2 + i) * 4
      const key = y > .48 && x < -.04 && z > -.25 ? 2.55 : 0
      const strip = abs(x - .59) < .104 && z > .15 && y > -.54 ? 3.75 : 0
      const rim = z < -.36 && y > 0 && x > -.1 ? 2.72 : 0
      const bounce = .085 + .14 * (1 + y) + (y < -.67 ? .19 : 0)
      pixels[index] = bounce + key + strip * .96 + rim * .77
      pixels[index + 1] = bounce + key * .98 + strip + rim * .92
      pixels[index + 2] = bounce * 1.05 + key * .96 + strip * 1.05 + rim * 1.17
      pixels[index + 3] = 1
    }
  }
  const map = new DataTexture(pixels, size * 2, size, RGBAFormat, FloatType)
  map.mapping = EquirectangularReflectionMapping
  map.needsUpdate = true
  return map
}

export function studio(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true, powerPreference: 'low-power' })
  const camera = new PerspectiveCamera(25, 1, 200, 1250)
  const scene = new Scene()
  if (context.getExtension('EXT_color_buffer_float') || context.getExtension('EXT_color_buffer_half_float')) {
    scene.environment = softboxes()
    scene.environmentIntensity = .79
  } else {
    scene.add(new HemisphereLight(0xfffaf8, 0xb9c4d6, 2.45))
  }
  const key = new DirectionalLight(0xfffbf7, 1.9)
  const rim = new DirectionalLight(0xe4eeff, 1.64)
  const fill = new DirectionalLight(0xebf0ff, .46)
  key.position.set(-5, 6, 3)
  rim.position.set(3.2, 4, -4.8)
  fill.position.set(4, -1, 3)
  scene.add(key, rim, fill)
  const resize = (width: number, height: number) => {
    const pixelRatio = Math.min(2, Math.max(1.25, devicePixelRatio), 1440 / Math.max(width, height))
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.position.z = Math.max(568, 625 / camera.aspect)
    camera.position.y = -7
    camera.updateProjectionMatrix()
  }
  return { renderer, camera, scene, resize }
}

// Sample each cup's lower contour once. Projecting it on rotation keeps the
// two contact shadows under the cushions without a second 3D rendering pass.
export function shadow(body: Group, camera: PerspectiveCamera) {
  const floor = new Group()
  const samples: [Vector3[], Vector3[]] = [[], []]
  body.updateMatrixWorld(true)
  body.traverse(child => {
    if (!(child instanceof Mesh)) return
    const position = child.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i += 23) {
      const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(child.matrixWorld)
      if (p.y < -36) samples[p.x < 0 ? 0 : 1].push(p)
    }
  })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#fff')
  gradient.addColorStop(.22, '#ffffffcf')
  gradient.addColorStop(.48, '#ffffff65')
  gradient.addColorStop(.72, '#ffffff1a')
  gradient.addColorStop(1, '#ffffff00')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const map = new CanvasTexture(canvas)
  function patch(width: number, height: number, opacity: number) {
    const material = new MeshBasicMaterial({ color: 0x182746, map, transparent: true, opacity, depthWrite: false })
    const mesh = new Mesh(new PlaneGeometry(width, height), material)
    floor.add(mesh)
    return mesh
  }
  const diffuse = patch(227, 33, .146)
  const contacts = samples.map(points => ({
    points, projections: points.map(() => new Vector3()), spot: patch(107, 12, .21),
  }))
  function project() {
    const { z, y } = camera.position
    let bottom = Infinity
    for (const { points, projections, spot } of contacts) {
      let low = Infinity
      for (let i = 0; i < points.length; i++) {
        const p = projections[i]!.copy(points[i]!).applyQuaternion(body.quaternion)
        const ratio = z / (z - p.z)
        p.x *= ratio
        p.y = y + (p.y - y) * ratio
        low = Math.min(low, p.y)
      }
      let sum = 0, x = 0
      for (const p of projections) {
        const w = Math.max(0, 1 - (p.y - low) / 18) ** 2
        x += p.x * w
        sum += w
      }
      bottom = Math.min(low, bottom)
      spot.position.set(x / sum, low, 0)
    }
    let center = 0
    for (const { spot } of contacts) {
      const distance = spot.position.y - bottom
      spot.material.opacity = .205 / (1 + distance * .12)
      spot.scale.y = 1 + .042 * distance
      spot.position.y = bottom - 4.65 + distance * .09
      center += spot.position.x * .5
    }
    diffuse.position.set(center, bottom - 5, 0)
  }
  return { floor, project }
}
