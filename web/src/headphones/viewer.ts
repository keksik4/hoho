import { Group, Mesh, type Material, type Texture } from 'three'
import { models, wrap } from './catalog.ts'
import { ch720 } from './ch720.ts'
import { xm5 } from './xm5.ts'
import { tune } from './tune.ts'
import { shadow, studio } from './studio.ts'

const makers = [ch720, xm5, tune]
const { abs, min, max, sin, cos, exp } = Math
const limit = (x: number, bound: number) => min(bound, max(-bound, x))

type Callbacks = { ready: () => void; failed: () => void }
type Display = { group: Group; body: Group; project: () => void; yaw: number; pitch: number }

export type Viewer = ReturnType<typeof createViewer>

export function createViewer(
  canvas: HTMLCanvasElement, context: WebGL2RenderingContext,
  index: number, paused: boolean, reduced: boolean,
  { ready, failed }: Callbacks,
) {
  const { scene, renderer, camera, resize } = studio(canvas, context)
  const displays = new Map<number, Display>()
  let target = index, track = index, from = index, slide = 1
  let frame = 0, last = 0, clock = 0, fling = 0, hold = 0, resume = 0
  let visible = true, sized = false, disposed = false, loaded = false, dragging = false
  let stopped = paused, still = reduced, redraw = true, returning = false
  let preparing = false, compiled = false

  function display(i: number) {
    const cached = displays.get(i)
    if (cached) return cached
    const group = new Group(), body = makers[i]!()
    const { floor, project } = shadow(body, camera)
    group.add(body, floor)
    scene.add(group)
    const result = { group, body, project, yaw: 0, pitch: 0 }
    displays.set(i, result)
    return result
  }

  function request(force = true) {
    redraw ||= force
    if (!frame && !disposed && visible && sized && !document.hidden) {
      frame = requestAnimationFrame(draw)
    }
  }

  function draw(now: number) {
    frame = 0
    if (disposed || !visible || document.hidden || !sized) return
    // Keep the still image visible while the driver compiles the shaders.
    if (!compiled) {
      if (preparing) return
      preparing = true
      try {
        display(index)
        void renderer.compileAsync(scene, camera).then(() => {
          compiled = true
          request()
        }, () => { if (!disposed) failed() })
      } catch {
        failed()
      }
      return
    }
    const idle = !dragging && slide >= 1 && !fling && !returning
    // The slight idle motion needs fewer frames than direct manipulation.
    if (!redraw && idle && now - last < 32) return request(false)
    redraw = false
    const dt = min(.05, (now - last) / 1000)
    last = now
    if (!stopped && !dragging && now > hold) clock += dt
    if (fling) {
      const current = displays.get(index)
      if (current) current.yaw += fling * dt
      fling *= exp(-6 * dt)
      if (abs(fling) < .016) fling = 0
    }
    if (returning) {
      const current = displays.get(index)!
      const decay = still ? 0 : exp(-13 * dt)
      current.yaw *= decay
      current.pitch *= decay
      returning = abs(current.yaw) + abs(current.pitch) > .001
    }
    if (slide < 1) {
      slide = still ? 1 : min(1, slide + dt / .66)
      const ease = 1 - exp(-7 * slide) * (cos(6.65 * slide) + 1.05 * sin(6.65 * slide))
      track = slide === 1 ? target : from + (target - from) * ease
    }
    const width = 2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.z * camera.aspect
    try {
      for (let i = 0; i < models.length; i++) {
        const half = models.length / 2
        const x = wrap(i - track + half) - half
        if (abs(x) > .94) {
          const obj = displays.get(i)
          if (obj) obj.group.visible = false
          continue
        }
        const obj = display(i)
        const pose = models[i]!
        obj.group.visible = true
        obj.group.position.x = x * width
        obj.group.scale.setScalar(1 - .16 * abs(x))
        const lift = sin(clock * .97) * .85 + abs(x) * 7
        obj.body.position.y = lift
        obj.body.rotation.set(
          pose.pitch + obj.pitch + .032 * sin(clock * .54),
          pose.yaw + obj.yaw + .245 * sin(clock * .52) - x * .58,
          pose.roll + .012 * sin(clock * .8), 'ZXY',
        )
        obj.project()
      }
      renderer.render(scene, camera)
      if (!loaded) {
        loaded = true
        ready()
      }
    } catch {
      failed()
      return
    }
    window.clearTimeout(resume)
    if (slide < 1 || fling || returning) request(false)
    else if (!stopped && !dragging) {
      if (now < hold) resume = window.setTimeout(() => request(), hold - now)
      else request(false)
    }
  }

  const size = new ResizeObserver(([entry]) => {
    if (!entry || disposed) return
    const { width, height } = entry.contentRect
    sized = width >= 2 && height >= 2
    if (sized) {
      resize(Math.round(width), Math.round(height))
      request()
    }
  })
  const intersection = new IntersectionObserver(([entry]) => {
    visible = Boolean(entry?.isIntersecting)
    if (visible) request()
  })
  const wake = () => request()
  document.addEventListener('visibilitychange', wake)
  size.observe(canvas)
  intersection.observe(canvas)

  return {
    select(next: number) {
      if (next === index) return
      from = track
      target += wrap(next - index) === 1 ? 1 : -1
      index = next
      slide = 0
      returning = false
      fling = 0
      const obj = displays.get(next)
      if (obj) obj.yaw = obj.pitch = 0
      request()
    },
    motion(pause: boolean, reduce: boolean) {
      stopped = pause
      still = reduce
      if (stopped || still) fling = 0
      request()
    },
    drag(start: boolean, momentum = 0) {
      dragging = start
      if (start) returning = false
      if (!start && track !== target && slide === 1) {
        from = track
        slide = 0
      }
      fling = still || stopped ? 0 : limit(momentum, 6)
      hold = performance.now() + 1800
      request()
    },
    pan(offset: number) {
      if (still) return
      slide = 1
      track = target + limit(offset, .83)
      request()
    },
    rotate(yaw: number, pitch: number) {
      returning = false
      fling = 0
      const current = displays.get(index)
      if (current) {
        current.yaw += yaw
        current.pitch = limit(current.pitch + pitch, .68)
      }
      hold = performance.now() + 1800
      request()
    },
    reset() {
      const current = displays.get(index)
      if (current) {
        // Take the short route back even after several complete revolutions.
        const yaw = current.yaw + .245 * sin(clock * .52)
        current.yaw = Math.atan2(sin(yaw), cos(yaw))
        current.pitch += .032 * sin(clock * .54)
        returning = true
      }
      hold = performance.now() + 1200
      clock = fling = 0
      request()
    },
    dispose() {
      if (disposed) return
      disposed = true
      cancelAnimationFrame(frame)
      window.clearTimeout(resume)
      size.disconnect()
      intersection.disconnect()
      document.removeEventListener('visibilitychange', wake)
      const materials = new Set<Material & { map?: Texture }>()
      const geometries = new Set<Mesh['geometry']>()
      scene.traverse(node => {
        if (node instanceof Mesh) {
          geometries.add(node.geometry)
          materials.add(node.material)
        }
      })
      for (const geometry of geometries) geometry.dispose()
      for (const material of materials) {
        material.map?.dispose()
        material.dispose()
      }
      scene.environment?.dispose()
      renderer.dispose()
      if (!canvas.isConnected && !context.isContextLost()) renderer.forceContextLoss()
    },
  }
}
