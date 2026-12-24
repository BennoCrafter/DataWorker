// App state: the library list, the open library, search/filters/sort, toasts, and the actions that change them.
import { batch, createEffect, createMemo, createRoot, createSignal, on } from 'solid-js'
import { createSolidTable, getCoreRowModel, getSortedRowModel, type ColumnSizingState, type SortingState, type SortingFn, type Updater } from '@tanstack/solid-table'
import { open, save } from '@tauri-apps/plugin-dialog'
import { confirmDialog } from './components/Confirm'
import { revealItemInDir } from '@tauri-apps/plugin-opener'
import * as api from './lib/native'
import type { AppInfo, DataRecord, Field, Library, LibraryLayout, LibrarySummary, SavedView } from './lib/native'
import { parseNum, passesAll, searchRecords, type Filter } from './filter'
import { t } from './i18n'
import { isMac } from './lib/env'
import { prefs } from './prefs'

export const [info, setInfo] = createSignal<AppInfo>({ version: '', dataDir: '' })
export const [libraries, setLibraries] = createSignal<LibrarySummary[]>([])
/** The open library. Replaced as a whole on every change. shortcut: re-renders all rows per edit, fine for a few thousand records. */
export const [lib, setLib] = createSignal<Library | null>(null)
export const [search, setSearch] = createSignal('')
export const [filters, setFilters] = createSignal<Filter[]>([])
export const [sorting, setSorting] = createSignal<SortingState>([])
/** The record the Form view shows. */
export const [formId, setFormId] = createSignal<string>()
export const [dialog, setDialog] = createSignal<'settings' | 'edit-fields' | 'new-library' | null>(null)
export const [loaded, setLoaded] = createSignal(false)
/** The record shown in the Detail window (table double-click / Enter). */
export const [detailId, setDetailId] = createSignal<string>()

// ---------- toasts ----------
export interface Toast { id: number; text: string; action?: { label: string; run: () => void } }
export const [toasts, setToasts] = createSignal<Toast[]>([])
let toastId = 0
export function toast(text: string, action?: Toast['action']) {
  const id = ++toastId
  setToasts((l) => [...l, { id, text, action }])
  setTimeout(() => dismiss(id), 10000)
}
export const dismiss = (id: number) => setToasts((l) => l.filter((x) => x.id !== id))
export const fail = (e: unknown) => toast(`${t('error.generic')} ${e}`)

// ---------- layout ----------
export const view = () => lib()?.layout.view ?? 'table'

/** Fields in the user's column order (fields added later go last). */
export const orderedFields = () => {
  const l = lib()
  if (!l) return []
  const order = l.layout.columnOrder ?? []
  const pos = (f: Field) => (order.includes(f.key) ? order.indexOf(f.key) : 1e6 + l.fields.indexOf(f))
  return [...l.fields].sort((a, b) => pos(a) - pos(b))
}
export const isHidden = (key: string) => lib()?.layout.hidden?.includes(key) ?? false

/** Changes the UI layout locally at once and stores it with the library. */
export function setLayout(patch: Partial<LibraryLayout>) {
  const l = lib()
  if (!l) return
  const layout = { ...l.layout, ...patch }
  setLib({ ...l, layout })
  api.updateLibrary(l.id, { layout }).catch(fail)
}
export const setView = (v: NonNullable<LibraryLayout['view']>) => setLayout({ view: v })

// column widths change on every pointer move while resizing: kept apart from lib() and stored once the drag settles
export const [columnSizing, setColumnSizing] = createSignal<ColumnSizingState>({})
let widthsTimer: ReturnType<typeof setTimeout> | undefined
function flushWidths() {
  if (widthsTimer === undefined) return
  clearTimeout(widthsTimer)
  widthsTimer = undefined
  setLayout({ columnWidths: columnSizing() })
}
const resolve = <T,>(u: Updater<T>, old: T) => (typeof u === 'function' ? (u as (o: T) => T)(old) : u)

// ---------- the rows every view shows: searched, filtered, sorted ----------
const numSort: SortingFn<DataRecord> = (a, b, id) => {
  const x = parseNum(a.getValue<string>(id)), y = parseNum(b.getValue<string>(id))
  return (isNaN(x) ? -Infinity : x) - (isNaN(y) ? -Infinity : y)
}
const textSort: SortingFn<DataRecord> = (a, b, id) =>
  a.getValue<string>(id).localeCompare(b.getValue<string>(id), undefined, { numeric: true, sensitivity: 'base' })

export const table = createRoot(() => {
  // memos: TanStack recomputes whenever it sees a new array; layout-only changes keep the same records and fields
  const records = createMemo(() => lib()?.records ?? [])
  const fields = createMemo(() => lib()?.fields ?? [])
  const found = createMemo(() => searchRecords(records(), fields(), search()))
  const data = createMemo(() => found().filter((r) => passesAll(r, filters())))
  const columns = createMemo(() => fields().map((f) => ({
    id: f.key,
    accessorFn: (r: DataRecord) => r.values[f.key] ?? '',
    sortingFn: ['number', 'currency', 'rating'].includes(f.type) ? numSort : textSort,
  })))
  const visibility = createMemo(() => Object.fromEntries((lib()?.layout.hidden ?? []).map((k) => [k, false])))
  return createSolidTable<DataRecord>({
    get data() { return data() },
    get columns() { return columns() },
    state: {
      get sorting() { return sorting() },
      get columnVisibility() { return visibility() },
      get columnOrder() { return lib()?.layout.columnOrder ?? [] },
      get columnSizing() { return columnSizing() },
    },
    onSortingChange: (u) => setSorting(resolve(u, sorting())),
    onColumnOrderChange: (u) => setLayout({ columnOrder: resolve(u, lib()?.layout.columnOrder ?? []) }),
    onColumnSizingChange: (u) => {
      // TanStack stores 0 when dragged past the minimum; keep the width it shows
      setColumnSizing(Object.fromEntries(Object.entries(resolve(u, columnSizing())).map(([k, w]) => [k, Math.max(60, w)])))
      clearTimeout(widthsTimer)
      widthsTimer = setTimeout(flushWidths, 400)
    },
    columnResizeMode: 'onChange',
    defaultColumn: { minSize: 60, maxSize: 1200 },
    sortDescFirst: false,
    getRowId: (r) => r.id,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })
})
export const rows = () => table.getRowModel().rows.map((r) => r.original)

// ---------- libraries ----------
export async function refreshLibraries() {
  setLibraries(await api.listLibraries())
}

/** Libraries in the user's sidebar order; new ones go to the end. */
export const orderedLibraries = () => {
  const order = prefs.libraryOrder
  const pos = (id: string) => (order.includes(id) ? order.indexOf(id) : 1e6)
  return libraries().map((l, i) => ({ l, i })).sort((a, b) => pos(a.l.id) - pos(b.l.id) || a.i - b.i).map((x) => x.l)
}

export async function selectLibrary(id: string | null) {
  flushWidths()
  setDetailId(undefined)
  setSearch('')
  setFilters([])
  setSorting([])
  setFormId(undefined)
  if (!id) return setLib(null)
  try {
    const l = await api.getLibrary(id)
    setColumnSizing(l.layout.columnWidths ?? {})
    setLib(l)
    try { localStorage.setItem('lastLibrary', id) } catch { /* not remembered */ }
  } catch (e) { fail(e) }
}

export async function startup() {
  try {
    setInfo(await api.appInfo())
    await refreshLibraries()
    let last: string | null = null
    try { last = localStorage.getItem('lastLibrary') } catch { /* none */ }
    const list = libraries()
    const pick = list.find((l) => l.id === last) ?? orderedLibraries()[0]
    if (pick) await selectLibrary(pick.id)
  } catch (e) { fail(e) }
  setLoaded(true)
  if (prefs.autoBackup) api.backupIfDue(prefs.backupDays, prefs.backupKeep).catch(fail)
}

export async function backupNow() {
  try {
    await api.backupNow(prefs.backupKeep)
    toast(t('backup.done'))
  } catch (e) { fail(e) }
}

export const deleteCurrentLibrary = () => { const l = lib(); if (l) return deleteLibrary(l.id) }

export async function deleteLibrary(id: string) {
  const l = libraries().find((x) => x.id === id)
  if (!l) return
  const yes = await confirmDialog(t('confirm.deleteLibrary', { name: l.name, count: l.recordCount }), { okLabel: t('common.delete'), danger: true })
  if (!yes) return
  try {
    await api.deleteLibrary(l.id)
    await refreshLibraries()
    if (lib()?.id === l.id) await selectLibrary(orderedLibraries()[0]?.id ?? null)
    toast(t('toast.libraryDeleted', { name: l.name }), {
      label: t('common.undo'),
      run: async () => {
        try { await api.restoreLibrary(l.id); await refreshLibraries(); await selectLibrary(l.id) } catch (e) { fail(e) }
      },
    })
  } catch (e) { fail(e) }
}

export async function importCsv() {
  const path = await open({ multiple: false, directory: false, filters: [{ name: 'CSV', extensions: ['csv', 'txt'] }] })
  if (!path) return
  try {
    const l = await api.importCsv(path)
    await refreshLibraries()
    await selectLibrary(l.id)
    toast(t('toast.imported', { name: l.name, count: l.records.length }))
  } catch (e) { fail(e) }
}

/** Renames or re-icons a library (sidebar menu) without opening it. */
export async function patchLibrary(id: string, patch: { name?: string; icon?: string }) {
  try {
    const updated = await api.updateLibrary(id, patch)
    const l = lib()
    if (l?.id === id) setLib({ ...l, name: updated.name, icon: updated.icon })
    await refreshLibraries()
  } catch (e) { fail(e) }
}

export const exportCsv = () => { const l = lib(); if (l) return exportLibraryCsv(l) }

export async function exportLibraryCsv(l: { id: string; name: string }) {
  const path = await save({ defaultPath: `${l.name}.csv`, filters: [{ name: 'CSV', extensions: ['csv'] }] })
  if (!path) return
  try {
    await api.exportCsv(l.id, path)
    toast(t('toast.exported'), { label: t(isMac ? 'common.showInFinder' : 'common.showFile'), run: () => revealItemInDir(path).catch(fail) })
  } catch (e) { fail(e) }
}

// ---------- records ----------
const replaceRecord = (rec: DataRecord) => {
  const l = lib()
  if (l) setLib({ ...l, records: l.records.map((r) => (r.id === rec.id ? rec : r)) })
}

export async function saveValue(recordId: string, key: string, value: string): Promise<void> {
  if (recordId === DRAFT) return saveDraft(key, value)
  const l = lib()
  const rec = l?.records.find((r) => r.id === recordId)
  if (!l || !rec || (rec.values[key] ?? '') === value) return
  // show it at once; the backend's answer replaces it
  replaceRecord({ ...rec, values: { ...rec.values, [key]: value } })
  try { replaceRecord(await api.updateRecord(l.id, recordId, { [key]: value })) } catch (e) { replaceRecord(rec); fail(e) }
}

// "New record" only shows a local draft; it's saved once a field gets a value, so empty records never reach disk.
const DRAFT = 'draft'
let draftSaving: Promise<string | undefined> | undefined

async function saveDraft(key: string, value: string): Promise<void> {
  if (draftSaving) {
    const id = await draftSaving
    if (id) await saveValue(id, key, value)
    return
  }
  const l = lib()
  if (!l || !value.trim()) return
  draftSaving = api.createRecord(l.id, { [key]: value }).then((rec) => {
    if (lib()?.id === l.id) setLib({ ...lib()!, records: lib()!.records.map((r) => r.id === DRAFT ? rec : r) })
    if (formId() === DRAFT) setFormId(rec.id)
    refreshLibraries()
    return rec.id
  }, (e) => { fail(e); return undefined })
  try { await draftSaving } finally { draftSaving = undefined }
}

/** Drops an unsaved draft once the user moves on (other record, view or library). */
function dropDraft() {
  const l = lib()
  if (!draftSaving && l?.records.some((r) => r.id === DRAFT)) setLib({ ...l, records: l.records.filter((r) => r.id !== DRAFT) })
}

/** Shows an empty draft in the Form view; clears the search so it can't hide. */
export function newRecord() {
  const l = lib()
  if (!l) return
  dropDraft()
  const now = new Date().toISOString()
  // batched so the drop-draft effect only sees the finished state
  batch(() => {
    setSearch('')
    setFilters([])
    setLib({ ...lib()!, records: [...lib()!.records, { id: DRAFT, values: {}, createdAt: now, updatedAt: now }] })
    setFormId(DRAFT)
    setView('form')
  })
}

/** A short name for a record: its first filled text value. */
export const recordTitle = (r: DataRecord) => {
  const fields = orderedFields()
  const f = fields.find((f) => f.type === 'text' && r.values[f.key]) ?? fields.find((f) => r.values[f.key])
  return (f && r.values[f.key]) || t('record.untitled')
}

export async function deleteRecord(rec: DataRecord) {
  const l = lib()
  if (!l) return
  const yes = await confirmDialog(t('confirm.deleteRecord', { title: recordTitle(rec) }), { okLabel: t('common.delete'), danger: true })
  if (!yes) return
  if (rec.id === DRAFT) return dropDraft()
  const index = l.records.findIndex((r) => r.id === rec.id)
  try {
    const removed = await api.deleteRecord(l.id, rec.id)
    setLib({ ...lib()!, records: lib()!.records.filter((r) => r.id !== rec.id) })
    refreshLibraries()
    toast(t('toast.recordDeleted'), {
      label: t('common.undo'),
      run: async () => {
        try {
          await api.restoreRecord(l.id, removed, index)
          if (lib()?.id === l.id) setLib(await api.getLibrary(l.id))
          refreshLibraries()
        } catch (e) { fail(e) }
      },
    })
  } catch (e) { fail(e) }
}

// ---------- saved filters ----------
export function applySavedView(v: SavedView) {
  setSearch(v.search)
  setFilters(v.filters)
  setSorting(v.sort.map((s) => ({ id: s.field, desc: s.desc })))
}

export async function saveCurrentView(name: string) {
  const l = lib()
  if (!l) return
  const v: SavedView = {
    id: crypto.randomUUID(), name, search: search(), filters: filters(),
    sort: sorting().map((s) => ({ field: s.id, desc: s.desc })),
  }
  await updateViews([...l.views, v])
  return v
}

export async function deleteSavedView(id: string) {
  const l = lib()
  if (l) await updateViews(l.views.filter((v) => v.id !== id))
}

async function updateViews(views: SavedView[]) {
  const l = lib()!
  setLib({ ...l, views })
  await api.updateLibrary(l.id, { views }).catch(fail)
}

createRoot(() => createEffect(on([formId, () => view(), () => lib()?.id], ([id, v]) => { if (id !== DRAFT || v !== 'form') dropDraft() }, { defer: true })))
