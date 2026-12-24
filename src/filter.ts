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

export const passesAll = (r: DataRecord, filters: Filter[]) => filters.every((f) => passes(f, r.values[f.field]))

/** Lowercase without accents: "Ägypten" → "agypten", "Süß" → "suss". */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss')

/** Whether `q` is a typo or two away from the start of `word`; swapped neighbours count as one typo. */
function nearly(q: string, word: string): boolean {
  // short words and numbers have too many neighbours to guess
  const allowed = q.length < 4 || /\d/.test(q) ? 0 : q.length < 8 ? 1 : 2
  if (!allowed) return false
  let before: number[] = []
  let prev = Array.from({ length: word.length + 1 }, (_, j) => j)
  for (let i = 1; i <= q.length; i++) {
    const row = [i]
    for (let j = 1; j <= word.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (q[i - 1] === word[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && q[i - 1] === word[j - 2] && q[i - 2] === word[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    before = prev
    prev = row
  }
  return Math.min(...prev) <= allowed
}

/** Words that say nothing about a record: "Weihnachten mit Schiff" should find "Nikolaus auf Schiff". */
const FILLER = new Set(['mit', 'auf', 'und', 'im', 'in', 'am', 'an', 'von', 'der', 'die', 'das', 'ein', 'eine',
  'with', 'on', 'and', 'the', 'of', 'a'])

/** Records containing every search word except fillers, in any field and order. Typos are only forgiven when nothing matches
 *  exactly, because results keep the table's sort order and near misses would mix with real hits.
 *  shortcut: typos are matched from the start of a word, not inside compounds; upgrade if people miss those. */
export function searchRecords(records: DataRecord[], fields: Field[], search: string): DataRecord[] {
  const typed = fold(search).split(/\s+/).filter(Boolean)
  if (!typed.length) return records
  const telling = typed.filter((w) => !FILLER.has(w))
  const words = telling.length ? telling : typed
  const texts = records.map((r) => fields.map((f) => fold(r.values[f.key] ?? '')).join('\n'))
  const exact = records.filter((_, i) => words.every((w) => texts[i].includes(w)))
  if (exact.length) return exact
  return records.filter((_, i) => {
    const tokens = texts[i].split(/[^\p{L}\p{N}]+/u)
    return words.every((w) => texts[i].includes(w) || tokens.some((t) => nearly(w, t)))
  })
}
