import assert from 'node:assert/strict'
import { test } from 'node:test'
import { searchRecords } from '../src/filter.ts'

const fields = [{ key: 'thema', label: 'Thema', type: 'text' }, { key: 'titel', label: 'Titel', type: 'text' }]
const records = [
  ['Weihnachten', 'Nikolaus auf Schiff, figur 2001'],
  ['Weihnachten', 'Nikolaus mit Rentier'],
  ['Märchen', 'Froschkönig'],
  ['Ostern', 'Hase'],
  ['Sonstiges', 'Vase'],
].map(([thema, titel], i) => ({ id: String(i), values: { thema, titel }, createdAt: '', updatedAt: '' }))
const find = (q) => searchRecords(records, fields, q).map((r) => r.id).join()

test('search', () => {
  for (const [q, ids] of [
    ['', '0,1,2,3,4'], ['  ', '0,1,2,3,4'],
    ['schiff weihnachten', '0'], // any order, across fields
    ['weihnachten mit schiff', '0'], ['mit', '1'], // fillers only count on their own
    ['marchen', '2'], ['Maerchen', '2'], ['MÄRCHEN', '2'],
    ['nikolas', '0,1'], ['Nikoluas shciff', '0'], ['Froshkönig', '2'],
    ['hase', '3'], // an exact hit hides near misses
    ['2002', ''], ['xyz', ''], ['Dampflok', ''],
  ]) assert.equal(find(q), ids, q)
})
