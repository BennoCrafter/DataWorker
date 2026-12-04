// One record in a floating window with every field large and editable; Previous/Next (or ←/→) walk the current
// search, filter and sort order.
import { createEffect, For, onCleanup, onMount, Show } from 'solid-js'
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-solid'
import { deleteRecord, detailId, lib, orderedFields, recordTitle, rows, saveValue, setDetailId } from '../state'
import { t } from '../i18n'
import { FieldInput } from './Field'
import { Modal } from './Modal'

export function DetailWindow(p: { onClose: () => void }) {
  const index = () => rows().findIndex((r) => r.id === detailId())
  const record = () => rows()[index()]
  const go = (i: number) => { const r = rows()[i]; if (r) setDetailId(r.id) }

  let deleting = false
  const remove = async () => {
    const rec = record()
    if (!rec) return
    const i = index()
    deleting = true
    await deleteRecord(rec)
    deleting = false
    if (lib()?.records.some((r) => r.id === rec.id)) return // cancelled
    const next = rows()[Math.min(i, rows().length - 1)]
    if (next) setDetailId(next.id)
    else p.onClose()
  }

  const keys = (e: KeyboardEvent) => {
    const typing = (e.target as Element).closest('input, textarea, select, [contenteditable]')
    // only keys pressed inside this window (not in a confirmation on top of it)
    const here = (e.target as Element).closest('dialog')?.querySelector('.detail-window')
    if (typing || !here || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index() - 1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(index() + 1) }
  }
  // gone from the results (deleted elsewhere, filtered out): close
  createEffect(() => { if (!record() && !deleting) p.onClose() })
  onMount(() => window.addEventListener('keydown', keys))
  onCleanup(() => window.removeEventListener('keydown', keys))

  return (
    <Show when={record()}>
      {(rec) => (
        <Modal wide title={recordTitle(rec())} onClose={p.onClose}
          footer={<>
            <button class="btn danger" onClick={remove}><Trash2 size={20} aria-hidden="true" />{t('record.delete')}</button>
            <span class="spacer" />
            <button class="btn primary" onClick={p.onClose}>{t('common.done')}</button>
          </>}>
          <div class="detail-window">
            <div class="form-nav detail-nav">
              <button class="btn" disabled={index() <= 0} onClick={() => go(index() - 1)} aria-keyshortcuts="ArrowLeft">
                <ChevronLeft size={22} aria-hidden="true" />{t('form.previous')}
              </button>
              <span class="form-pos" aria-live="polite">{t('form.position', { n: index() + 1, total: rows().length })}</span>
              <button class="btn" disabled={index() >= rows().length - 1} onClick={() => go(index() + 1)} aria-keyshortcuts="ArrowRight">
                {t('form.next')}<ChevronRight size={22} aria-hidden="true" />
              </button>
            </div>
            <form class="form-fields detail-fields" onSubmit={(e) => e.preventDefault()}>
              <For each={orderedFields()}>{(f) => (
                <div class="form-row">
                  <label for={`d-${f.key}`}>{f.label}</label>
                  <FieldInput id={`d-${f.key}`} field={f} value={rec().values[f.key] ?? ''} onSave={(v) => saveValue(rec().id, f.key, v)} />
                </div>
              )}</For>
            </form>
          </div>
        </Modal>
      )}
    </Show>
  )
}
