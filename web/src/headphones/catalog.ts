import { t } from '../i18n.ts'

export const models = [
  { title: 'Sony WH-CH720N', color: 'granatowe', image: 'wh-ch720n', yaw: -.91, pitch: -.207, roll: -.076 },
  { title: 'Sony WH-1000XM5', color: 'platynowosrebrne', image: 'wh-1000xm5', yaw: -.876, pitch: -.18, roll: -.066 },
  { title: 'JBL Tune 720BT', color: 'czarne', image: 'tune-720bt', yaw: -.894, pitch: -.223, roll: -.283 },
] as const

export function wrap(value: number) {
  const size = models.length
  return ((value % size) + size) % size
}

export function asIndex(value: number) {
  return Number.isFinite(value) ? wrap(Math.trunc(value)) : 0
}

export function colorLabel(color: typeof models[number]['color']) {
  return t(color, { granatowe: 'navy blue', platynowosrebrne: 'platinum silver', czarne: 'black' }[color])
}
