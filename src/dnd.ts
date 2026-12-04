// Pointer-based drag to reorder (works the same in WKWebView and browsers, unlike HTML5 drag events).
import { createSignal } from 'solid-js'

/** Returns a copy of `list` with the item at `from` moved to `to`. */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
  const l = [...list]
  l.splice(to, 0, ...l.splice(from, 1))
  return l
}

/** Alt+Arrow on a focused item moves it by one; returns true when handled. */
export function moveByKey(e: KeyboardEvent, i: number, count: number, onMove: (from: number, to: number) => void, axis: 'x' | 'y' = 'y') {
  if (!e.altKey) return false
  const by = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 }[e.key]
  if (!by || (axis === 'y') !== (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return false
  e.preventDefault()
  if (i + by >= 0 && i + by < count) onMove(i, i + by)
  return true
}

/**
 * Drag one of `items()` along an axis. The dragged item follows the pointer, the others slide aside (via `style(i)`),
 * and `onDrop(from, to)` runs on release. A press that moves less than 5px stays a normal click.
 */
export function createReorder(o: { axis: 'x' | 'y'; items: () => HTMLElement[]; onDrop: (from: number, to: number) => void }) {
  const [drag, setDrag] = createSignal<{ from: number; to: number; delta: number; size: number } | null>(null)
  const x = o.axis === 'x'

  function start(e: PointerEvent, from: number) {
    if (e.button !== 0) return
    const rects = o.items().map((el) => el.getBoundingClientRect())
    if (!rects[from]) return
    const lo = (r: DOMRect) => (x ? r.left : r.top), len = (r: DOMRect) => (x ? r.width : r.height)
    const gap = rects.length > 1 ? Math.max(0, lo(rects[1]) - lo(rects[0]) - len(rects[0])) : 0
    const at = (ev: PointerEvent) => (x ? ev.clientX : ev.clientY)
    const origin = at(e)
    let active = false

    const onMove = (ev: PointerEvent) => {
      const delta = at(ev) - origin
      if (!active && Math.abs(delta) < 5) return
      if (!active) document.documentElement.classList.add('is-dragging')
      active = true
      const center = lo(rects[from]) + len(rects[from]) / 2 + delta
      const to = rects.filter((r, i) => i !== from && lo(r) + len(r) / 2 < center).length
      setDrag({ from, to, delta, size: len(rects[from]) + gap })
    }
    const end = (drop: boolean) => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', esc, true)
      const root = document.documentElement
      root.classList.remove('is-dragging')
      // items jump to their new places at once; only the sliding while dragging is animated
      root.classList.add('just-dropped')
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('just-dropped')))
      const d = drag()
      setDrag(null)
      if (!active) return
      // the release after a drag must not also count as a click (sorting, selecting)
      const swallow = (ev: Event) => { ev.stopPropagation(); ev.preventDefault() }
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }))
      if (drop && d && d.from !== d.to) o.onDrop(d.from, d.to)
    }
    const up = () => end(true)
    const cancel = () => end(false)
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && active) { ev.stopPropagation(); end(false) } }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', esc, true)
  }

  /** Inline style for item `i`: follows the pointer when dragged, slides aside to make room otherwise. */
  function style(i: number): Record<string, string> {
    const d = drag()
    if (!d) return {}
    const tr = (px: number) => (x ? `translateX(${px}px)` : `translateY(${px}px)`)
    if (i === d.from) return { transform: tr(d.delta), transition: 'none' }
    const shift = d.from < d.to && i > d.from && i <= d.to ? -d.size : d.to < d.from && i >= d.to && i < d.from ? d.size : 0
    return { transform: tr(shift) }
  }

  return { start, style, drag, isDragged: (i: number) => drag()?.from === i }
}
