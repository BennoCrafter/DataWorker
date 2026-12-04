// Search and the plain-word filters ("contains", "is before", ...) applied to records.
import type { DataRecord, Field, FieldType, SavedView } from './lib/native'

export type Filter = SavedView['filters'][number]

/** "12,50 €" → 12.5. shortcut: "1.234,56" parses as 1.234, fine for typed prices; upgrade if people type thousands separators. */
export const parseNum = (s: string) => parseFloat(s.replace(/[^\d,.-]/g, '').replace(',', '.'))

/** The filter choices that make sense for a field type; the first is the default. */
export function opsFor(type: FieldType): string[] {
  switch (type) {
    case 'number': case 'currency': case 'rating': return ['eq', 'lt', 'gt']
    case 'date': return ['on', 'before', 'after']
    case 'boolean': return ['yes', 'no']
    case 'choice': return ['oneof']
    default: return ['contains', 'is', 'empty']
  }
}

/** Choice filters keep their picked options one per line in `value`. */
export const splitChoices = (v: string) => v.split('\n').filter(Boolean)

function passes(f: Filter, raw: string | undefined): boolean {
  const v = (raw ?? '').trim()
  const want = f.value.trim()
  switch (f.op) {
    case 'contains': return v.toLowerCase().includes(want.toLowerCase())
    case 'is': return v.toLowerCase() === want.toLowerCase()
    case 'empty': return v === ''
    case 'eq': return want === '' || parseNum(v) === parseNum(want)
    case 'lt': return want === '' || parseNum(v) < parseNum(want)
    case 'gt': return want === '' || parseNum(v) > parseNum(want)
    // ISO dates compare correctly as text
    case 'on': return want === '' || v === want
    case 'before': return want === '' || (v !== '' && v < want)
    case 'after': return want === '' || (v !== '' && v > want)
    case 'yes': return v === 'true'
    case 'no': return v !== 'true'
    case 'oneof': { const set = splitChoices(f.value); return set.length === 0 || set.includes(v) }
    default: return true
  }
}

export function matches(r: DataRecord, fields: Field[], search: string, filters: Filter[]): boolean {
  const q = search.trim().toLowerCase()
  if (q && !fields.some((f) => (r.values[f.key] ?? '').toLowerCase().includes(q))) return false
  return filters.every((f) => passes(f, r.values[f.field]))
}
