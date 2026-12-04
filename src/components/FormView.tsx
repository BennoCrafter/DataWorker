// One record at a time with big labeled inputs; Previous/Next walk through the current search results.
import { For, Show } from 'solid-js'
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-solid'
import { deleteRecord, formId, newRecord, orderedFields, rows, saveValue, setFormId } from '../state'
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
              <ChevronLeft size={22} aria-hidden="true" />{t('form.previous')}
            </button>
            <span class="form-pos" aria-live="polite">{t('form.position', { n: index() + 1, total: rows().length })}</span>
            <button class="btn" disabled={index() >= rows().length - 1} onClick={() => go(index() + 1)}>
              {t('form.next')}<ChevronRight size={22} aria-hidden="true" />
            </button>
            <span class="spacer" />
            <button class="btn" onClick={newRecord}><Plus size={20} aria-hidden="true" />{t('record.new')}</button>
            <button class="btn danger" onClick={() => deleteRecord(rec())}><Trash2 size={20} aria-hidden="true" />{t('record.delete')}</button>
          </div>
          <form class="form-fields" onSubmit={(e) => e.preventDefault()}>
            <For each={orderedFields()}>{(f) => (
              <div class="form-row">
                <label for={`f-${f.key}`}>{f.label}</label>
                <FieldInput id={`f-${f.key}`} field={f} value={rec().values[f.key] ?? ''} onSave={(v) => saveValue(rec().id, f.key, v)} />
              </div>
            )}</For>
          </form>
        </div>
      )}
    </Show>
  )
}
