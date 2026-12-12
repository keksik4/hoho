// Liquid Glass UI, controls/glass/physics.ts (MIT). See public/NOTICE.txt.
export type Spring = { x: number; v: number }

/** Damped spring toward `target` (omega = speed, zeta = damping ratio; 1 = critical). */
export function stepSpring(s: Spring, target: number, omega: number, zeta: number, dt: number) {
  const d = s.x - target
  if (zeta > 0.9995) {
    const b = s.v + omega * d
    const e = Math.exp(-omega * dt)
    s.x = target + (d + b * dt) * e
    s.v = (s.v - omega * b * dt) * e
  } else {
    const wd = omega * Math.sqrt(1 - zeta * zeta)
    const b = (s.v + zeta * omega * d) / wd
    const e = Math.exp(-zeta * omega * dt)
    const cos = Math.cos(wd * dt)
    const sin = Math.sin(wd * dt)
    const x = (d * cos + b * sin) * e
    s.x = target + x
    s.v = e * wd * (b * cos - d * sin) - zeta * omega * x
  }
  const settled = Math.abs(s.x - target) < 5e-4 * Math.max(1, Math.abs(target)) && Math.abs(s.v) < 0.005
  if (settled) {
    s.x = target
    s.v = 0
  }
  return !settled
}
