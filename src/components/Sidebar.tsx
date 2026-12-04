// The list of libraries on the left, with New / Import / Settings below.
// Drag a library to reorder it (or Alt+↑/↓), right-click or "…" for its menu, drag the right edge to resize.
import { createSignal, For, Show } from 'solid-js'
import { Ellipsis, FileUp, Plus, Settings } from 'lucide-solid'
import type { LibrarySummary } from '../lib/native'
import {
  deleteLibrary, exportLibraryCsv, importCsv, lib, orderedLibraries, patchLibrary, selectLibrary, setDialog,
} from '../state'
import { prefs, setPref } from '../prefs'
import { t } from '../i18n'
import { LIB_ICONS, LibraryIcon, type LibIcon } from '../icons'
import { createReorder, move, moveByKey } from '../dnd'
import { ContextMenu } from './ContextMenu'
import { Modal } from './Modal'

const MIN = 180, MAX = 420
const clamp = (w: number) => Math.round(Math.min(MAX, Math.max(MIN, w)))

export function Sidebar() {
  let nav!: HTMLElement, list!: HTMLUListElement
  const [menu, setMenu] = createSignal<{ x: number; y: number; l: LibrarySummary; anchor?: HTMLElement }>()
  const [renaming, setRenaming] = createSignal<string>()
  const [iconFor, setIconFor] = createSignal<LibrarySummary>()

  const reorder = (from: number, to: number) => {
    const ids = move(orderedLibraries().map((l) => l.id), from, to)
    setPref('libraryOrder', ids)
    // the list re-renders; keep the keyboard focus on the moved library
    queueMicrotask(() => list.querySelector<HTMLElement>(`[data-id="${ids[to]}"] .lib-item`)?.focus())
  }
  const dnd = createReorder({ axis: 'y', items: () => [...list.children] as HTMLElement[], onDrop: reorder })

  const openMenu = (l: LibrarySummary, x: number, y: number, anchor?: HTMLElement) => setMenu({ x, y, l, anchor })
  const menuItems = (l: LibrarySummary) => [
    { label: t('menu.rename'), run: () => setRenaming(l.id) },
    { label: t('menu.changeIcon'), run: () => setIconFor(l) },
    { label: t('library.editFields'), run: async () => { if (lib()?.id !== l.id) await selectLibrary(l.id); setDialog('edit-fields') } },
    { label: t('menu.exportCsv'), run: () => exportLibraryCsv(l) },
    'separator' as const,
    { label: t('menu.deleteLibrary'), danger: true, run: () => deleteLibrary(l.id) },
  ]

  // ---- width ----
  const width = () => nav.getBoundingClientRect().width
  const setWidth = (w: number | null) => setPref('sidebarWidth', w === null ? null : clamp(w))
  const startResize = (e: PointerEvent) => {
    e.preventDefault()
    const x0 = e.clientX, w0 = width()
    let w = w0
    document.documentElement.classList.add('is-resizing')
    const onMove = (ev: PointerEvent) => {
      w = clamp(w0 + ev.clientX - x0)
      // live via the CSS variable; stored once on release
      document.documentElement.style.setProperty('--sidebar-w', `${w}px`)
    }
    const up = () => {
      window.removeEventListener('pointermove', onMove)
      document.documentElement.classList.remove('is-resizing')
      if (w !== w0) setWidth(w)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', up, { once: true })
  }
  const resizeKeys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -16, ArrowRight: 16 }[e.key]
    if (by) { e.preventDefault(); setWidth(width() + by) }
  }

  return (
    <nav ref={nav} class="sidebar" aria-label={t('sidebar.title')}>
      <div class="sidebar-top" data-tauri-drag-region />
      <h2 class="sidebar-title">{t('sidebar.title')}</h2>
      <ul ref={list} class="lib-list">
        <For each={orderedLibraries()}>{(l, i) => (
          <li data-id={l.id} class="lib-li reorderable" classList={{ dragging: dnd.isDragged(i()) }} style={dnd.style(i())}
            onPointerDown={(e) => renaming() !== l.id && dnd.start(e, i())}
            onContextMenu={(e) => { e.preventDefault(); openMenu(l, e.clientX, e.clientY) }}>
            <Show when={renaming() === l.id} fallback={
              <>
                <button class="lib-item" aria-current={lib()?.id === l.id ? 'page' : undefined} onClick={() => selectLibrary(l.id)}
                  aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                  onKeyDown={(e) => {
                    if (moveByKey(e, i(), orderedLibraries().length, reorder)) return
                    if (e.key === 'F2') { e.preventDefault(); setRenaming(l.id) }
                  }}>
                  <LibraryIcon icon={l.icon} />
                  <span class="lib-name">{l.name}</span>
                  <span class="lib-count" aria-label={t('library.count', { count: l.recordCount })}>{l.recordCount}</span>
                </button>
                <button class="lib-more" aria-haspopup="menu" aria-label={t('menu.more', { name: l.name })}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); openMenu(l, r.left, r.bottom + 4, e.currentTarget) }}>
                  <Ellipsis size={18} aria-hidden="true" />
                </button>
              </>
            }>
              <RenameInput name={l.name} onDone={(name) => {
                setRenaming(undefined)
                if (name && name !== l.name) patchLibrary(l.id, { name })
                queueMicrotask(() => list.querySelector<HTMLElement>(`[data-id="${l.id}"] .lib-item`)?.focus())
              }} />
            </Show>
          </li>
        )}</For>
      </ul>
      <div class="sidebar-actions">
        <button class="btn" onClick={() => setDialog('new-library')}><Plus size={20} aria-hidden="true" />{t('library.new')}</button>
        <button class="btn" onClick={importCsv}><FileUp size={20} aria-hidden="true" />{t('library.import')}</button>
        <button class="btn" onClick={() => setDialog('settings')}><Settings size={20} aria-hidden="true" />{t('settings.title')}</button>
      </div>
      <div class="sidebar-resizer" role="separator" aria-orientation="vertical" tabIndex={0} aria-label={t('sidebar.resize')}
        aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={prefs.sidebarWidth ?? undefined}
        onPointerDown={startResize} onDblClick={() => setWidth(null)} onKeyDown={resizeKeys} />

      <Show when={menu()} keyed>{(m) => (
        <ContextMenu x={m.x} y={m.y} label={m.l.name} items={menuItems(m.l)} onClose={() => setMenu(undefined)} anchor={m.anchor} />
      )}</Show>
      <Show when={iconFor()} keyed>{(l) => (
        <Modal title={t('menu.changeIcon')} onClose={() => setIconFor(undefined)}>
          <fieldset class="icon-picker">
            <legend class="sr-only">{t('editor.icon')}</legend>
            <For each={Object.keys(LIB_ICONS) as LibIcon[]}>{(key) => (
              <button type="button" class="icon-choice" aria-pressed={l.icon === key} aria-label={key}
                onClick={() => { setIconFor(undefined); patchLibrary(l.id, { icon: key }) }}>
                <LibraryIcon icon={key} size={26} />
              </button>
            )}</For>
          </fieldset>
        </Modal>
      )}</Show>
    </nav>
  )
}

/** Inline name editor in the sidebar: Enter or leaving saves, Escape cancels. */
function RenameInput(p: { name: string; onDone: (name: string | null) => void }) {
  let done = false
  const finish = (v: string | null) => { if (!done) { done = true; p.onDone(v) } }
  return (
    <input class="input lib-rename" value={p.name} aria-label={t('menu.renameLabel')}
      ref={(el) => queueMicrotask(() => { el.focus(); el.select() })}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); finish(e.currentTarget.value.trim()) }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(null) }
      }}
      onBlur={(e) => finish(e.currentTarget.value.trim())} />
  )
}
