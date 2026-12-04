// Dev-only fake backend so `pnpm dev` works in a plain browser. Answers the same IPC commands as the Rust side
// (see native.ts) plus the dialog/opener plugin calls, all in memory.
import { mockIPC } from '@tauri-apps/api/mocks'
import type { DataRecord, Field, Library, LibraryPatch } from './native'
import books from '../../sample_data/sample_books.csv?raw'
import movies from '../../sample_data/sample_movies.csv?raw'

const now = () => new Date().toISOString()
const id = () => crypto.randomUUID()
const PALETTE = ['blue', 'green', 'orange', 'purple', 'red', 'teal', 'pink', 'yellow']
const cover = (text: string, color: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="${color}"/><text x="100" y="160" font-size="22" text-anchor="middle" fill="white" font-family="sans-serif">${text}</text></svg>`)}`
const files: Record<string, string> = {}

function fromCsv(name: string, icon: string, csv: string): Library {
  const [head, ...lines] = csv.trim().split('\n').map((l) => l.split(';'))
  const cols = head.slice(1)
  const rows = lines.map((l) => l.slice(1))
  const fields: Field[] = cols.map((c, i) => {
    const vals = rows.map((r) => r[i])
    if (c === 'genre') {
      const opts = [...new Set(vals)]
      return { key: c, label: 'Genre', type: 'choice', options: opts.map((label, j) => ({ label, color: PALETTE[j % PALETTE.length] })) }
    }
    return { key: c, label: c[0].toUpperCase() + c.slice(1), type: vals.every((v) => !isNaN(Number(v))) ? 'number' : 'text' }
  })
  const records: DataRecord[] = rows.map((r) => ({
    id: id(), values: Object.fromEntries(cols.map((c, i) => [c, r[i]])), createdAt: now(), updatedAt: now(),
  }))
  return { id: id(), name, icon, fields, records, layout: {}, views: [], createdAt: now(), updatedAt: now() }
}

const libs: Library[] = [fromCsv('Books', 'book', books), fromCsv('Movies', 'film', movies)]
// show off the other field types on the books
const b = libs[0]
b.fields.push(
  { key: 'read', label: 'Read', type: 'boolean' },
  { key: 'stars', label: 'My stars', type: 'rating' },
  { key: 'price', label: 'Price', type: 'currency' },
  { key: 'bought', label: 'Bought on', type: 'date' },
  { key: 'cover', label: 'Cover', type: 'attachment' },
  { key: 'link', label: 'Website', type: 'url' },
  { key: 'notes', label: 'Notes', type: 'note' },
)
b.records.forEach((r, i) => {
  Object.assign(r.values, { read: i % 3 ? 'true' : '', stars: String((i % 5) + 1), price: `${(9.99 + i).toFixed(2).replace('.', ',')}`, bought: `20${10 + (i % 15)}-0${(i % 9) + 1}-1${i % 9}` })
  if (i < 6) {
    r.values.cover = `cover${i}.svg`
    files[`cover${i}.svg`] = cover(r.values.title.slice(0, 14), ['#3b82f6', '#16a34a', '#ea580c', '#9333ea', '#dc2626', '#0d9488'][i])
  }
})
b.records[0].values.link = 'en.wikipedia.org/wiki/Nineteen_Eighty-Four'

const lib = (libId: string) => {
  const l = libs.find((l) => l.id === libId)
  if (!l) throw new Error('library not found')
  return l
}
const summary = (l: Library) => {
  const { records, layout, views, ...rest } = l
  return { ...rest, recordCount: records.length }
}
const trash: Library[] = []
const clone = <T>(v: T): T => structuredClone(v)
const keyOf = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '_') || id().slice(0, 8)

type A = Record<string, any>
const handlers: Record<string, (a: A) => unknown> = {
  app_info: () => ({ version: '0.1.0-dev', dataDir: '/Users/grandpa/Library/Application Support/DataWorker' }),
  list_libraries: () => libs.map(summary),
  get_library: (a) => lib(a.id),
  create_library: (a) => {
    const l: Library = {
      id: id(), name: a.name, icon: a.icon, fields: a.fields.map((f: Field) => ({ ...f, key: f.key || keyOf(f.label) })),
      records: [], layout: {}, views: [], createdAt: now(), updatedAt: now(),
    }
    libs.push(l)
    return l
  },
  update_library: (a) => {
    const l = lib(a.id)
    const patch: LibraryPatch = a.patch
    if (patch.fields) {
      patch.fields = patch.fields.map((f) => ({ ...f, key: f.key || keyOf(f.label) }))
      const keep = new Set(patch.fields.map((f) => f.key))
      for (const r of l.records) for (const k of Object.keys(r.values)) if (!keep.has(k)) delete r.values[k]
    }
    Object.assign(l, patch, { updatedAt: now() })
    return l
  },
  delete_library: (a) => { trash.push(lib(a.id)); libs.splice(libs.indexOf(lib(a.id)), 1) },
  restore_library: (a) => { const l = trash.find((l) => l.id === a.id)!; libs.push(l); return summary(l) },
  create_record: (a) => {
    const r: DataRecord = { id: id(), values: a.values, createdAt: now(), updatedAt: now() }
    lib(a.libraryId).records.push(r)
    return r
  },
  update_record: (a) => {
    const r = lib(a.libraryId).records.find((r) => r.id === a.recordId)!
    Object.assign(r.values, a.values)
    r.updatedAt = now()
    return r
  },
  delete_record: (a) => {
    const l = lib(a.libraryId)
    const i = l.records.findIndex((r) => r.id === a.recordId)
    return l.records.splice(i, 1)[0]
  },
  restore_record: (a) => { lib(a.libraryId).records.splice(a.index, 0, a.record) },
  add_attachment: () => {
    const name = `picked-${Date.now()}.svg`
    files[name] = cover('New picture', '#64748b')
    return name
  },
  import_csv: () => { const l = fromCsv('Imported movies', 'film', movies); libs.push(l); return l },
  export_csv: () => undefined,
  backup_now: () => '/mock/backups/DataWorker-now.zip',
  backup_if_due: () => null,
  // plugins
  'plugin:dialog|message': (a) => {
    const ok = typeof a.buttons === 'object' && a.buttons ? (Object.values(a.buttons)[0] as string[])[0] : 'Yes'
    return confirm(a.message) ? ok : 'No'
  },
  'plugin:dialog|open': () => '/Users/grandpa/Desktop/picked-file',
  'plugin:dialog|save': (a) => `/Users/grandpa/Desktop/${a.options?.defaultPath ?? 'export.csv'}`,
  'plugin:opener|open_url': (a) => { window.open(a.url, '_blank', 'noopener') },
  'plugin:opener|reveal_item_in_dir': (a) => console.info('reveal', a.paths),
}

mockIPC((cmd, args) => {
  const h = handlers[cmd]
  if (!h) return console.warn('mock: unhandled', cmd, args)
  return clone(h((args ?? {}) as A))
})
// attachments: dataDir paths → the in-memory pictures
;(window as any).__TAURI_INTERNALS__.convertFileSrc = (p: string) => files[p.split('/').pop()!] ?? p
