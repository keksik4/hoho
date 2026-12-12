import { still } from './glass/controls.tsx'
import type { MouseEvent } from 'react'

const paper = ['#ffda45', '#ff654c', '#496dff', '#ffd6fc', '#5be3ab']
export function burst(x: number, y: number, amount: number) {
  if (still()) return
  for (let i = 0; i < amount; i++) {
    const spark = document.createElement('span')
    spark.className = 'spark'
    spark.style.backgroundColor = paper[i % paper.length]!
    spark.style.left = x + 'px'
    spark.style.top = y + 'px'
    spark.style.borderRadius = i % 2 ? '1px' : '50%'
    document.body.appendChild(spark)
    const angle = 2 * Math.PI * i / amount + .35
    const strength = (amount > 10 ? 72 : 30) * (.8 + Math.random())
    const dx = strength * Math.cos(angle)
    const dy = strength * Math.sin(angle)
    const anim = spark.animate([
      { transform: 'scale(0)' },
      { transform: `translate(${dx*.76}px,${dy*.8}px) rotate(140deg) scale(1)`, offset: .4 },
      { transform: `translate(${dx}px,${dy+28}px) rotate(320deg) scale(.1)`, opacity: 0 },
    ], { duration: amount > 10 ? 820 : 470, easing: 'cubic-bezier(.15,.55,.35,1)' })
    anim.onfinish = anim.oncancel = () => spark.remove()
  }
}

export function press(event: MouseEvent) {
  if (still() || !(event.target instanceof Element)) return
  const button = event.target.closest('button')
  if (!button || button.disabled) return
  button.animate([{ scale: '.94' }, { scale: '1.035', offset: .58 }, { scale: '1' }], {
    duration: 340, easing: 'cubic-bezier(.24,.74,.34,1)',
  })
  if (button.closest('dialog') || button.hasAttribute('data-play')) return
  const rect = button.getBoundingClientRect()
  const x = event.detail ? event.clientX : rect.x + rect.width * .75
  const y = event.detail ? event.clientY : rect.y + rect.height * .5
  burst(x, y, 6)
}

export function flyTicket(from: DOMRect, to: DOMRect) {
  if (still()) return
  const card = document.createElement('img')
  card.src = '/ticket.svg'
  card.alt = ''
  card.className = 'flyer'
  card.style.left = from.x + from.width / 2 - 40 + 'px'
  card.style.top = from.y + from.height / 2 - 35 + 'px'
  document.body.appendChild(card)
  const x = to.x + to.width / 2 - from.x - from.width / 2
  const y = to.y + to.height / 2 - from.y - from.height / 2
  const anim = card.animate([
    { transform: 'scale(.4) rotate(-35deg)' },
    { transform: `translate(${x*.45}px,${y*.35-80}px) rotate(16deg) scale(1.25)`, offset: .48 },
    { transform: `translate(${x}px,${y}px) rotate(-14deg) scale(.55)` },
  ], { duration: 760, easing: 'cubic-bezier(.28,.65,.38,1)' })
  anim.oncancel = () => card.remove()
  anim.onfinish = () => {
    card.remove()
    burst(to.x + to.width / 2, to.y + to.height / 2, 20)
  }
}
