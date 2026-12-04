// Library title with its actions, then the view switcher, search, filters, columns and "New record".
import { createSignal, For, Show } from 'solid-js'
import { Columns3, Download, Filter, LayoutGrid, Pencil, Plus, Search, SquarePen, Table2 } from 'lucide-solid'
import { Transition } from 'solid-transition-group'
import { Dynamic } from 'solid-js/web'
import { applySavedView, exportCsv, filters, lib, newRecord, search, setDialog, setSearch, setView, view } from '../state'
import { t } from '../i18n'
import { LibraryIcon } from '../icons'
import { FilterPanel } from './FilterPanel'
import { ColumnsPanel } from './ColumnsPanel'

const VIEWS = [
  { id: 'table', icon: Table2, label: 'view.table' },
  { id: 'form', icon: SquarePen, label: 'view.form' },
  { id: 'cards', icon: LayoutGrid, label: 'view.cards' },
] as const

export function Toolbar() {
  const [panel, setPanel] = createSignal<'filter' | 'columns' | null>(null)
  const toggle = (p: 'filter' | 'columns') => setPanel(panel() === p ? null : p)

  return (
    <>
      <header class="lib-head" data-tauri-drag-region>
        <LibraryIcon icon={lib()!.icon} size={28} />
        <h1 data-tauri-drag-region>{lib()!.name}</h1>
        <span class="muted" data-tauri-drag-region>
          {lib()!.records.length === 1 ? t('library.countOne') : t('library.count', { count: lib()!.records.length })}
        </span>
        <span class="spacer" data-tauri-drag-region />
        {/* "Delete library…" lives in the sidebar's right-click menu and the field editor, not up here */}
        <button class="btn quiet" onClick={() => setDialog('edit-fields')}><Pencil size={18} aria-hidden="true" />{t('library.editFields')}</button>
        <button class="btn quiet" onClick={exportCsv}><Download size={18} aria-hidden="true" />{t('library.export')}</button>
      </header>

      <div class="toolbar">
        <div class="segmented" role="group" aria-label={t('view.label')}>
          <For each={VIEWS}>{(v) => (
            <button class="btn" aria-pressed={view() === v.id} onClick={() => setView(v.id)}>
              <Dynamic component={v.icon} size={18} aria-hidden="true" />{t(v.label)}
            </button>
          )}</For>
        </div>
        <label class="search">
          <Search size={18} aria-hidden="true" />
          <span class="sr-only">{t('search.label')}</span>
          <input id="search" type="search" class="input" placeholder={t('search.placeholder')} value={search()}
            onInput={(e) => setSearch(e.currentTarget.value)} />
        </label>
        <button class="btn" aria-expanded={panel() === 'filter'} onClick={() => toggle('filter')}>
          <Filter size={18} aria-hidden="true" />{t('filter.button')}
          <Show when={filters().length}><span class="badge">{filters().length}</span></Show>
        </button>
        <Show when={lib()!.views.length}>
          <label class="sr-only" for="saved-views">{t('saved.label')}</label>
          <select id="saved-views" class="input saved-select" value=""
            onChange={(e) => { const v = lib()!.views.find((v) => v.id === e.currentTarget.value); if (v) applySavedView(v); e.currentTarget.value = '' }}>
            <option value="">{t('saved.pick')}</option>
            <For each={lib()!.views}>{(v) => <option value={v.id}>{v.name}</option>}</For>
          </select>
        </Show>
        <Show when={view() === 'table'}>
          <button class="btn" aria-expanded={panel() === 'columns'} onClick={() => toggle('columns')}>
            <Columns3 size={18} aria-hidden="true" />{t('columns.button')}
          </button>
        </Show>
        <span class="spacer" />
        <button class="btn primary" onClick={newRecord}><Plus size={18} aria-hidden="true" />{t('record.new')}</button>
      </div>

      <Transition name="drop">
        <Show when={panel() === 'filter'}><FilterPanel onClose={() => setPanel(null)} /></Show>
      </Transition>
      <Transition name="drop">
        <Show when={panel() === 'columns' && view() === 'table'}><ColumnsPanel onClose={() => setPanel(null)} /></Show>
      </Transition>
    </>
  )
}
