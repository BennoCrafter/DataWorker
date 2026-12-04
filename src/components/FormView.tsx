// One record at a time with big labeled inputs; Previous/Next walk through the current search results.
import { For, Show } from 'solid-js'
import { Transition } from 'solid-transition-group'
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-solid'
import { deleteRecord, formId, newRecord, orderedFields, recordTitle, rows, saveValue, setFormId } from '../state'
import { t } from '../i18n'
import { FieldInput } from './Field'

export function FormView() {
  const index = () => Math.max(0, rows().findIndex((r) => r.id === formId()))
  const record = () => rows()[index()]
  const go = (i: number) => setFormId(rows()[i]?.id)

  return (
    <Show when={record()} fallback={<p class="hint center">{t('form.nothingFound')}</p>}>
      {(rec) => (
        <div class="form-view">
          <div class="form-nav">
            <button class="btn" disabled={index() === 0} onClick={() => go(index() - 1)}>
              <ChevronLeft size={20} aria-hidden="true" />{t('form.previous')}
            </button>
            <span class="form-pos" aria-live="polite">{t('form.position', { n: index() + 1, total: rows().length })}</span>
            <button class="btn" disabled={index() >= rows().length - 1} onClick={() => go(index() + 1)}>
              {t('form.next')}<ChevronRight size={20} aria-hidden="true" />
            </button>
            <span class="spacer" />
            <button class="btn quiet danger" onClick={() => deleteRecord(rec())}><Trash2 size={18} aria-hidden="true" />{t('record.delete')}</button>
            <button class="btn" onClick={newRecord}><Plus size={18} aria-hidden="true" />{t('record.new')}</button>
          </div>
          <Transition name="fade" mode="outin">
            <Show when={rec().id} keyed>{(id) => {
              // the leaving page keeps showing its own record while it fades out
              const r = () => rows().find((x) => x.id === id) ?? rec()
              return <div>
                <h2 class="form-title">{recordTitle(r())}</h2>
                <form class="form-fields" onSubmit={(e) => e.preventDefault()}>
                  <For each={orderedFields()}>{(f) => (
                    <div class={`form-row type-${f.type}`}>
                      <label for={`f-${f.key}`}>{f.label}</label>
                      <FieldInput id={`f-${f.key}`} field={f} value={r().values[f.key] ?? ''} onSave={(v) => saveValue(id, f.key, v)} />
                    </div>
                  )}</For>
                </form>
              </div>
            }}</Show>
          </Transition>
        </div>
      )}
    </Show>
  )
}
