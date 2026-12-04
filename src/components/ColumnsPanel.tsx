// Show/hide table columns with checkboxes; drag the grip (or Alt+↑/↓ on it) to change their order.
import { For } from 'solid-js'
import { GripVertical } from 'lucide-solid'
import { isHidden, lib, orderedFields, setLayout } from '../state'
import { t } from '../i18n'
import { createReorder, move, moveByKey } from '../dnd'

export function ColumnsPanel(p: { onClose: () => void }) {
  let list!: HTMLOListElement
  const reorder = (from: number, to: number) => {
    setLayout({ columnOrder: move(orderedFields().map((f) => f.key), from, to) })
    queueMicrotask(() => list.querySelectorAll<HTMLElement>('.grip')[to]?.focus())
  }
  const dnd = createReorder({ axis: 'y', items: () => [...list.children] as HTMLElement[], onDrop: reorder })
  const show = (key: string, on: boolean) => {
    const hidden = (lib()!.layout.hidden ?? []).filter((k) => k !== key)
    setLayout({ hidden: on ? hidden : [...hidden, key] })
  }
  return (
    <section class="panel" aria-label={t('columns.title')}>
      <h2 class="panel-title">{t('columns.title')}</h2>
      <ol ref={list} class="column-list">
        <For each={orderedFields()}>{(f, i) => (
          <li class="reorderable" classList={{ dragging: dnd.isDragged(i()) }} style={dnd.style(i())}>
            <button type="button" class="grip" aria-label={t('reorder.handle', { name: f.label })}
              aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" onPointerDown={(e) => dnd.start(e, i())}
              onKeyDown={(e) => moveByKey(e, i(), orderedFields().length, reorder)}>
              <GripVertical size={20} aria-hidden="true" />
            </button>
            <label class="check">
              <input type="checkbox" checked={!isHidden(f.key)} onChange={(e) => show(f.key, e.currentTarget.checked)} />
              {f.label}
            </label>
          </li>
        )}</For>
      </ol>
      <div class="panel-actions"><span class="spacer" /><button class="btn" onClick={p.onClose}>{t('common.done')}</button></div>
    </section>
  )
}
