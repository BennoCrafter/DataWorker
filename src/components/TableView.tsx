// The spreadsheet-like view: click a header to sort, drag it to move the column, drag its right edge to resize;
// click a cell to change it; double-click a row (or Enter) for the Detail window.
import { createSignal, For, Show } from 'solid-js'
import { ArrowDown, ArrowUp } from 'lucide-solid'
import type { Header } from '@tanstack/solid-table'
import type { DataRecord } from '../lib/native'
import { columnSizing, deleteRecord, detailId, lib, saveValue, setDetailId, table } from '../state'
import { t } from '../i18n'
import { createReorder, move, moveByKey } from '../dnd'
import { FieldInput, FieldValue } from './Field'
import { DetailWindow } from './DetailWindow'

export function TableView() {
  let headRow!: HTMLTableRowElement
  const [editing, setEditing] = createSignal<{ row: string; col: string } | null>(null)
  const [selected, setSelected] = createSignal<string>()
  const field = (key: string) => lib()!.fields.find((f) => f.key === key)!
  const isEditing = (row: string, col: string) => editing()?.row === row && editing()?.col === col

  // reorder within the visible columns; hidden ones keep their place in the full order
  const moveColumn = (from: number, to: number) => {
    const visible = table.getVisibleLeafColumns().map((c) => c.id)
    const all = table.getAllLeafColumns().map((c) => c.id) // already in the current column order
    table.setColumnOrder(move(all, all.indexOf(visible[from]), all.indexOf(visible[to])))
  }
  const dnd = createReorder({ axis: 'x', items: () => [...headRow.cells].slice(0, -1), onDrop: moveColumn })
  const dropSide = (i: number) => {
    const d = dnd.drag()
    return !d || d.from === d.to || i !== d.to ? undefined : d.to > d.from ? 'after' : 'before'
  }

  // only resized columns get a fixed width; the rest size to their content
  const width = (id: string, size: number) => (columnSizing()[id] ? { width: `${size}px`, 'min-width': `${size}px`, 'max-width': `${size}px` } : {})
  const startResize = (h: Header<DataRecord, unknown>, e: MouseEvent) => {
    e.stopPropagation()
    // start from the width it shows now, not TanStack's 150px default
    if (!columnSizing()[h.column.id]) {
      const w = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect().width
      table.setColumnSizing((s) => ({ ...s, [h.column.id]: Math.round(w) }))
    }
    h.getResizeHandler()(e)
  }
  const openDetail = (id: string) => { setEditing(null); setSelected(id); setDetailId(id) }
  // the first click of a double-click already opened a cell editor; a later double-click in it just selects a word
  let editedAt = 0
  const edit = (row: string, col: string) => { editedAt = Date.now(); setEditing({ row, col }) }
  const dblClick = (e: MouseEvent, id: string) => {
    if (!(e.target as Element).closest('input, textarea, select') || Date.now() - editedAt < 600) openDetail(id)
  }

  return (
    <div class="table-wrap" classList={{ resizing: !!table.getState().columnSizingInfo.isResizingColumn }}>
      <table class="data-table">
        <thead>
          <For each={table.getHeaderGroups()}>{(group) => (
            <tr ref={headRow}>
              <For each={group.headers}>{(h, i) => (
                <th class="col-head reorderable" style={{ ...width(h.column.id, h.getSize()), ...(dnd.isDragged(i()) ? dnd.style(i()) : {}) }}
                  classList={{ sized: !!columnSizing()[h.column.id], dragging: dnd.isDragged(i()), 'drop-before': dropSide(i()) === 'before', 'drop-after': dropSide(i()) === 'after' }}
                  aria-sort={h.column.getIsSorted() === 'asc' ? 'ascending' : h.column.getIsSorted() === 'desc' ? 'descending' : 'none'}
                  onPointerDown={(e) => dnd.start(e, i())}>
                  <button class="sort-btn" onClick={h.column.getToggleSortingHandler()} title={t('table.sortHint')}
                    aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
                    onKeyDown={(e) => moveByKey(e, i(), group.headers.length, moveColumn, 'x')}>
                    {field(h.column.id).label}
                    <Show when={h.column.getIsSorted() === 'asc'}><ArrowUp size={18} aria-hidden="true" /></Show>
                    <Show when={h.column.getIsSorted() === 'desc'}><ArrowDown size={18} aria-hidden="true" /></Show>
                  </button>
                  <span class="col-resizer" classList={{ active: h.column.getIsResizing() }} aria-hidden="true"
                    title={t('table.resizeHint')}
                    onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => startResize(h, e)}
                    onClick={(e) => e.stopPropagation()} onDblClick={(e) => { e.stopPropagation(); h.column.resetSize() }} />
                </th>
              )}</For>
              <th><span class="sr-only">{t('common.delete')}</span></th>
            </tr>
          )}</For>
        </thead>
        <tbody>
          <For each={table.getRowModel().rows}>{(row) => (
            <tr classList={{ selected: selected() === row.id }} onFocusIn={() => setSelected(row.id)}
              onClick={() => setSelected(row.id)} onDblClick={(e) => dblClick(e, row.id)}>
              <For each={row.getVisibleCells()}>{(cell) => {
                const f = () => field(cell.column.id)
                const value = () => row.original.values[cell.column.id] ?? ''
                return (
                  <td class={`cell type-${f().type}`} classList={{ sized: !!columnSizing()[cell.column.id] }}
                    style={width(cell.column.id, cell.column.getSize())}>
                    <Show when={isEditing(row.id, cell.column.id)} fallback={
                      <button class="cell-btn" onClick={() => edit(row.id, cell.column.id)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); openDetail(row.id) } }}
                        aria-label={`${f().label}: ${value() || t('table.empty')}. ${t('table.clickToChange')}`}>
                        <FieldValue field={f()} value={value()} />
                      </button>
                    }>
                      <FieldInput field={f()} value={value()} autofocus
                        onSave={(v) => { setEditing(null); saveValue(row.id, cell.column.id, v) }}
                        onCancel={() => setEditing(null)} />
                    </Show>
                  </td>
                )
              }}</For>
              <td class="row-actions">
                <Show when={selected() === row.id}>
                  <button class="btn small" onClick={() => openDetail(row.id)}>{t('detail.open')}</button>
                </Show>
                <button class="btn small quiet" onClick={() => deleteRecord(row.original)}>{t('common.delete')}</button>
              </td>
            </tr>
          )}</For>
        </tbody>
      </table>
      <Show when={detailId()}>
        <DetailWindow onClose={() => setDetailId(undefined)} />
      </Show>
    </div>
  )
}
