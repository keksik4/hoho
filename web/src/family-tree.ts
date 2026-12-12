import {
  AdditiveBlending, BufferGeometry, DirectionalLight, Float32BufferAttribute, Group,
  HemisphereLight, Mesh, OrthographicCamera, Points, Scene, ShaderMaterial,
  WebGLRenderer, type Material,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// One point per actual bulb, grouped into a single draw. The depth test hides
// bulbs on the back of the tree. Each bulb has its own phase and warm halo.
function illuminations(pine: Group) {
  const lamps: number[] = pine.getObjectByName('pine')?.userData.bulbs ?? []
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(lamps, 3))
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { seconds: { value: 0 }, diameter: { value: 1 } },
    vertexShader: `
      uniform float seconds;
      uniform float diameter;
      varying float glow;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        p.z += .036;
        gl_Position = projectionMatrix * p;
        float offset = dot(position, vec3(24., 37., 61.));
        glow = .68 + .28 * sin(seconds * 2.45 + offset) + .04 * sin(seconds * 7. + offset);
        gl_PointSize = diameter * (.74 + .28 * glow);
      }
    `,
    fragmentShader: `
      varying float glow;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float halo = pow(max(1. - r, 0.), 3.4);
        vec3 amber = mix(vec3(1.,.51,.13),vec3(1.,.94,.61),1. - smoothstep(.02,.2,r));
        gl_FragColor = vec4(amber, glow * halo);
      }
    `,
  })
  const garland = new Points(geometry, material)
  garland.renderOrder = 2
  pine.add(garland)
  return material.uniforms
}

function freeResources(tree: Group) {
  const materials = new Set<Material>()
  tree.traverse(node => {
    if (!(node instanceof Mesh || node instanceof Points)) return
    node.geometry.dispose()
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) materials.add(m)
  })
  materials.forEach(m => m.dispose())
}

export async function lightTree(canvas: HTMLCanvasElement, controller: AbortSignal,
  still: boolean, getLook: () => number) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!context || controller.aborted) return false
  const glb = await fetch('/family/pine.glb', { signal: controller, cache: 'force-cache' })
  if (!glb.ok) return false
  const { scene: pine } = await new GLTFLoader().parseAsync(await glb.arrayBuffer(), '/family/')
  if (controller.aborted) { freeResources(pine); return false }
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  const camera = new OrthographicCamera(-1.65, 1.65, 1.65, -1.65, .05, 14)
  camera.position.set(0, 1.55, 6)
  const scene = new Scene()
  const key = new DirectionalLight(0xffe6bc, 2.15)
  key.position.set(-2, 4, 3)
  const rim = new DirectionalLight(0x9edbff, 2.8)
  rim.position.set(4, 2, -3)
  const lamps = illuminations(pine)
  scene.add(pine, key, rim, new HemisphereLight(0xfaf4e5, 0x7d93bc, 1.32))

  let frame = 0
  let last = 0
  let live = false
  function draw(now: number) {
    if (!live || controller.aborted) return
    if (!still) frame = requestAnimationFrame(draw)
    if (now && now - last < 1000 / 30) return
    last = now
    const t = still ? 0 : now * .001
    lamps.seconds!.value = t
    const aim = still ? 0 : getLook() * .16 + Math.sin(.47 * t) * .028
    pine.rotation.y += (aim - pine.rotation.y) * .086
    renderer.render(scene, camera)
  }
  function resize() {
    const side = Math.max(1, Math.min(1024, Math.round(canvas.clientHeight * Math.min(devicePixelRatio, 2))))
    renderer.setSize(side, side, false)
    lamps.diameter!.value = side * .11
    if (live) { cancelAnimationFrame(frame); draw(0) }
  }
  function visibility() {
    live = !document.hidden && !controller.aborted
    cancelAnimationFrame(frame)
    if (live) draw(0)
  }
  const size = new ResizeObserver(resize)
  size.observe(canvas)
  document.addEventListener('visibilitychange', visibility)
  controller.addEventListener('abort', () => {
    cancelAnimationFrame(frame)
    size.disconnect()
    document.removeEventListener('visibilitychange', visibility)
    freeResources(pine)
    renderer.dispose()
  }, { once: true })
  resize()
  visibility()
  return true
}
