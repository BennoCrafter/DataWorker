// The spreadsheet-like view: click a header to sort, click a cell to change it.
import { createSignal, For, Show } from 'solid-js'
import { ArrowDown, ArrowUp } from 'lucide-solid'
import { deleteRecord, lib, saveValue, table } from '../state'
import { t } from '../i18n'
import { FieldInput, FieldValue } from './Field'

export function TableView() {
  const [editing, setEditing] = createSignal<{ row: string; col: string } | null>(null)
  const field = (key: string) => lib()!.fields.find((f) => f.key === key)!
  const isEditing = (row: string, col: string) => editing()?.row === row && editing()?.col === col

  return (
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <For each={table.getHeaderGroups()}>{(group) => (
            <tr>
              <For each={group.headers}>{(h) => (
                <th aria-sort={h.column.getIsSorted() === 'asc' ? 'ascending' : h.column.getIsSorted() === 'desc' ? 'descending' : 'none'}>
                  <button class="sort-btn" onClick={h.column.getToggleSortingHandler()} title={t('table.sortHint')}>
                    {field(h.column.id).label}
                    <Show when={h.column.getIsSorted() === 'asc'}><ArrowUp size={18} aria-hidden="true" /></Show>
                    <Show when={h.column.getIsSorted() === 'desc'}><ArrowDown size={18} aria-hidden="true" /></Show>
                  </button>
                </th>
              )}</For>
              <th><span class="sr-only">{t('common.delete')}</span></th>
            </tr>
          )}</For>
        </thead>
        <tbody>
          <For each={table.getRowModel().rows}>{(row) => (
            <tr>
              <For each={row.getVisibleCells()}>{(cell) => {
                const f = () => field(cell.column.id)
                const value = () => row.original.values[cell.column.id] ?? ''
                return (
                  <td class={`cell type-${f().type}`}>
                    <Show when={isEditing(row.id, cell.column.id)} fallback={
                      <button class="cell-btn" onClick={() => setEditing({ row: row.id, col: cell.column.id })}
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
                <button class="btn small quiet" onClick={() => deleteRecord(row.original)}>{t('common.delete')}</button>
              </td>
            </tr>
          )}</For>
        </tbody>
      </table>
    </div>
  )
}
