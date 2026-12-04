// The contract between the Solid UI and the Rust backend (src-tauri/src/lib.rs).
// Every backend call goes through here; command names and argument names must match the Rust side.
import { invoke } from '@tauri-apps/api/core'

export type FieldType =
  | 'text' | 'note' | 'number' | 'currency' | 'date' | 'boolean'
  | 'choice' | 'attachment' | 'rating' | 'url' | 'phone' | 'email'

export interface ChoiceOption { label: string; color: string }

export interface Field {
  key: string
  label: string
  type: FieldType
  /** only for `choice` */
  options?: ChoiceOption[]
}

/** Values are always plain strings, exactly as typed or imported; `type` only picks the input control and display.
 *  boolean: "true" | "" · rating: "0".."5" · date: "YYYY-MM-DD" · attachment: stored file name (see attachmentPath) */
export interface DataRecord {
  id: string
  values: Record<string, string>
  createdAt: string
  updatedAt: string
}

/** UI-owned state the backend stores verbatim and never interprets. */
export interface LibraryLayout {
  columnOrder?: string[]
  hidden?: string[]
  view?: 'table' | 'form' | 'cards'
  /** column key → width in px (Excel-style resize) */
  columnWidths?: Record<string, number>
}

export interface SavedView {
  id: string
  name: string
  search: string
  filters: { field: string; op: string; value: string }[]
  sort: { field: string; desc: boolean }[]
}

export interface Library {
  id: string
  name: string
  icon: string
  fields: Field[]
  records: DataRecord[]
  layout: LibraryLayout
  views: SavedView[]
  createdAt: string
  updatedAt: string
}

export type LibrarySummary = Omit<Library, 'records' | 'layout' | 'views'> & { recordCount: number }

export interface AppInfo { version: string; dataDir: string }

export type LibraryPatch = Partial<Pick<Library, 'name' | 'icon' | 'fields' | 'layout' | 'views'>>

export const appInfo = () => invoke<AppInfo>('app_info')

export const listLibraries = () => invoke<LibrarySummary[]>('list_libraries')
export const getLibrary = (id: string) => invoke<Library>('get_library', { id })
/** Field keys are derived from labels by the backend when `key` is empty. */
export const createLibrary = (name: string, icon: string, fields: Field[]) =>
  invoke<Library>('create_library', { name, icon, fields })
/** Removing a field also drops its values from every record. */
export const updateLibrary = (id: string, patch: LibraryPatch) => invoke<Library>('update_library', { id, patch })
/** Moves the library folder to <dataDir>/trash so restoreLibrary can undo it. */
export const deleteLibrary = (id: string) => invoke<void>('delete_library', { id })
export const restoreLibrary = (id: string) => invoke<LibrarySummary>('restore_library', { id })

export const createRecord = (libraryId: string, values: Record<string, string>) =>
  invoke<DataRecord>('create_record', { libraryId, values })
/** Merges `values` into the record. */
export const updateRecord = (libraryId: string, recordId: string, values: Record<string, string>) =>
  invoke<DataRecord>('update_record', { libraryId, recordId, values })
/** Returns the removed record, so the UI can offer Undo via restoreRecord. Attachments are kept until the library is deleted. */
export const deleteRecord = (libraryId: string, recordId: string) =>
  invoke<DataRecord>('delete_record', { libraryId, recordId })
/** Puts a deleted record back (same id) at `index`. */
export const restoreRecord = (libraryId: string, record: DataRecord, index: number) =>
  invoke<void>('restore_record', { libraryId, record, index })

/** Copies a file into the library's attachments folder; returns the stored file name to use as the field value. */
export const addAttachment = (libraryId: string, sourcePath: string) =>
  invoke<string>('add_attachment', { libraryId, sourcePath })
/** Absolute path of a stored attachment; show it with convertFileSrc() from @tauri-apps/api/core. */
export const attachmentPath = (info: AppInfo, libraryId: string, name: string) =>
  `${info.dataDir}/libraries/${libraryId}/attachments/${name}`

/** Semicolon CSV (old Bento export shape) → new library; column types are guessed. `name` defaults to the file name. */
export const importCsv = (path: string) => invoke<Library>('import_csv', { path })
export const exportCsv = (libraryId: string, path: string) => invoke<void>('export_csv', { libraryId, path })

/** Zips all libraries into <dataDir>/backups now and keeps the newest `keep`; returns the zip's path. */
export const backupNow = (keep: number) => invoke<string>('backup_now', { keep })
/** Same, but only when the newest backup is older than `intervalDays`; null if none was due. */
export const backupIfDue = (intervalDays: number, keep: number) => invoke<string | null>('backup_if_due', { intervalDays, keep })

/** Native menu items arrive as a `menu` event with one of these payloads (About is the native panel, Help opens the README in Rust). */
export type MenuCommand = 'new-library' | 'new-record' | 'import-csv' | 'export-csv' | 'settings' | 'check-updates' | 'find'
