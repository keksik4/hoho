import { useEffect, useRef, useState } from 'react'

export function FamilyPine({ look, still }: { look: number; still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [lit, setLit] = useState(false)
  const gaze = useRef(look)
  useEffect(() => { gaze.current = look }, [look])
  useEffect(() => {
    const tree = canvas.current
    if (!tree || document.documentElement.dataset.season === 'classic') return
    const controller = new AbortController()
    const { signal } = controller
    const lost = () => { controller.abort(); setLit(false) }
    tree.addEventListener('webglcontextlost', lost)
    import('./family-tree.ts')
      .then(module => signal.aborted ? false : module.lightTree(tree, signal, still, () => gaze.current))
      .then(ready => { if (!signal.aborted) setLit(ready) })
      .catch(() => { if (!signal.aborted) lost() })
    return () => {
      controller.abort()
      tree.removeEventListener('webglcontextlost', lost)
    }
  }, [still])
  return <div className="family-pine" data-ready={lit} aria-hidden="true">
    <canvas ref={canvas} />
  </div>
}
