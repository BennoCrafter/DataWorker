// Filters in plain words ("Price is less than 10"), plus saving them under a name.
import { createSignal, For, Index, Show } from 'solid-js'
import { Plus } from 'lucide-solid'
import type { Field } from '../lib/native'
import { applySavedView, deleteSavedView, fail, filters, lib, orderedFields, saveCurrentView, setFilters, setSearch, setSorting, toast } from '../state'
import { opsFor, splitChoices, type Filter } from '../filter'
import { t, type Key } from '../i18n'

export function FilterPanel(p: { onClose: () => void }) {
  const [name, setName] = createSignal('')
  const field = (key: string) => lib()!.fields.find((f) => f.key === key)
  const update = (i: number, patch: Partial<Filter>) => setFilters(filters().map((f, j) => (j === i ? { ...f, ...patch } : f)))
  const add = () => {
    const f = orderedFields()[0]
    if (f) setFilters([...filters(), { field: f.key, op: opsFor(f.type)[0], value: '' }])
  }
  const save = async () => {
    if (!name().trim()) return
    try { await saveCurrentView(name().trim()); toast(t('saved.done', { name: name().trim() })); setName('') } catch (e) { fail(e) }
  }

  return (
    <section class="panel" aria-label={t('filter.title')}>
      <h2 class="panel-title">{t('filter.title')}</h2>
      <Show when={filters().length} fallback={<p class="hint">{t('filter.none')}</p>}>
        <ul class="filter-list">
          <Index each={filters()}>{(f, i) => (
            <li class="filter-row">
              <select class="input" aria-label={t('filter.field')} value={f().field}
                onChange={(e) => { const nf = field(e.currentTarget.value)!; update(i, { field: nf.key, op: opsFor(nf.type)[0], value: '' }) }}>
                <For each={orderedFields()}>{(o) => <option value={o.key}>{o.label}</option>}</For>
              </select>
              <Show when={field(f().field)}>{(fd) => <>
                <select class="input" aria-label={t('filter.how')} value={f().op} onChange={(e) => update(i, { op: e.currentTarget.value })}>
                  <For each={opsFor(fd().type)}>{(op) => <option value={op}>{t(`op.${op}` as Key)}</option>}</For>
                </select>
                <FilterValue field={fd()} filter={f()} onChange={(value) => update(i, { value })} />
              </>}</Show>
              <button class="btn small quiet" onClick={() => setFilters(filters().filter((_, j) => j !== i))}>{t('common.remove')}</button>
            </li>
          )}</Index>
        </ul>
      </Show>
      <div class="panel-actions">
        <button class="btn" onClick={add}><Plus size={18} aria-hidden="true" />{t('filter.add')}</button>
        <button class="btn quiet" onClick={() => { setFilters([]); setSearch(''); setSorting([]) }}>{t('filter.clear')}</button>
        <span class="spacer" />
        <button class="btn primary" onClick={p.onClose}>{t('common.done')}</button>
      </div>

      <h3 class="panel-title">{t('saved.title')}</h3>
      <form class="panel-actions" onSubmit={(e) => { e.preventDefault(); save() }}>
        <label for="view-name">{t('saved.nameLabel')}</label>
        <input id="view-name" class="input" value={name()} onInput={(e) => setName(e.currentTarget.value)} placeholder={t('saved.namePlaceholder')} />
        <button class="btn" type="submit" disabled={!name().trim()}>{t('saved.save')}</button>
      </form>
      <ul class="saved-list">
        <For each={lib()!.views}>{(v) => (
          <li>
            <span class="saved-name">{v.name}</span>
            <button class="btn small" onClick={() => applySavedView(v)}>{t('saved.use')}</button>
            <button class="btn link danger" onClick={() => deleteSavedView(v.id)}>{t('common.delete')}</button>
          </li>
        )}</For>
      </ul>
    </section>
  )
}

function FilterValue(p: { field: Field; filter: Filter; onChange: (v: string) => void }) {
  const toggleChoice = (label: string, on: boolean) => {
    const set = splitChoices(p.filter.value).filter((l) => l !== label)
    p.onChange((on ? [...set, label] : set).join('\n'))
  }
  return (
    <Show when={!['empty', 'yes', 'no'].includes(p.filter.op)}>
      <Show when={p.field.type === 'choice'} fallback={
        <input class="input" aria-label={t('filter.value')} type={p.field.type === 'date' ? 'date' : 'text'}
          inputMode={['number', 'currency', 'rating'].includes(p.field.type) ? 'decimal' : undefined}
          value={p.filter.value} onInput={(e) => p.onChange(e.currentTarget.value)} />
      }>
        <div class="choice-checks">
          <For each={p.field.options ?? []}>{(o) => (
            <label class="check">
              <input type="checkbox" checked={splitChoices(p.filter.value).includes(o.label)}
                onChange={(e) => toggleChoice(o.label, e.currentTarget.checked)} />
              {o.label}
            </label>
          )}</For>
        </div>
      </Show>
    </Show>
  )
}
