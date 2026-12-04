// A small right-click menu at the pointer: kept on screen, arrow keys move, Escape or a click outside closes it.
import { For, onCleanup, onMount } from 'solid-js'
import { Portal } from 'solid-js/web'

export type MenuItem = { label: string; run: () => void; danger?: boolean } | 'separator'

export function ContextMenu(p: { x: number; y: number; label: string; items: MenuItem[]; onClose: () => void; anchor?: HTMLElement }) {
  let el!: HTMLDivElement
  const buttons = () => [...el.querySelectorAll<HTMLButtonElement>('[role=menuitem]')]
  const opener = document.activeElement as HTMLElement | null

  const close = (refocus = true) => {
    p.onClose()
    if (refocus) opener?.focus()
  }
  const outside = (e: PointerEvent) => {
    const target = e.target as Node
    if (el.contains(target)) return
    // a press on the "…" button that opened us closes the menu and swallows the click, so it toggles instead of reopening
    if (p.anchor?.contains(target)) p.anchor.addEventListener('click', (c) => c.stopPropagation(), { capture: true, once: true })
    close(false)
  }
  const blur = () => close(false)

  onMount(() => {
    const r = el.getBoundingClientRect()
    el.style.left = `${Math.max(4, Math.min(p.x, innerWidth - r.width - 4))}px`
    el.style.top = `${Math.max(4, Math.min(p.y, innerHeight - r.height - 4))}px`
    buttons()[0]?.focus()
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('blur', blur)
  })
  onCleanup(() => { window.removeEventListener('pointerdown', outside, true); window.removeEventListener('blur', blur) })

  const keys = (e: KeyboardEvent) => {
    const list = buttons(), i = list.indexOf(document.activeElement as HTMLButtonElement)
    const go = (n: number) => { e.preventDefault(); list[(n + list.length) % list.length]?.focus() }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i < 0 ? -1 : i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(-1)
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); close() }
  }

  return (
    <Portal>
      <div ref={el} class="context-menu" role="menu" aria-label={p.label} style={{ left: `${p.x}px`, top: `${p.y}px` }}
        onKeyDown={keys} onContextMenu={(e) => e.preventDefault()}>
        <For each={p.items}>{(item) => item === 'separator'
          ? <div class="menu-sep" role="separator" />
          : <button role="menuitem" tabIndex={-1} class={item.danger ? 'menu-item danger' : 'menu-item'}
              onClick={() => { close(false); item.run() }}>{item.label}</button>}
        </For>
      </div>
    </Portal>
  )
}
