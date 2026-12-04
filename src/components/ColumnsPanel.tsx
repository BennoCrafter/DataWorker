// Show/hide table columns with checkboxes and change their order with Up/Down buttons.
import { For } from 'solid-js'
import { ArrowDown, ArrowUp } from 'lucide-solid'
import { isHidden, lib, orderedFields, setLayout } from '../state'
import { t } from '../i18n'

export function ColumnsPanel(p: { onClose: () => void }) {
  const move = (i: number, by: number) => {
    const keys = orderedFields().map((f) => f.key)
    ;[keys[i], keys[i + by]] = [keys[i + by], keys[i]]
    setLayout({ columnOrder: keys })
  }
  const show = (key: string, on: boolean) => {
    const hidden = (lib()!.layout.hidden ?? []).filter((k) => k !== key)
    setLayout({ hidden: on ? hidden : [...hidden, key] })
  }
  return (
    <section class="panel" aria-label={t('columns.title')}>
      <h2 class="panel-title">{t('columns.title')}</h2>
      <ol class="column-list">
        <For each={orderedFields()}>{(f, i) => (
          <li>
            <label class="check">
              <input type="checkbox" checked={!isHidden(f.key)} onChange={(e) => show(f.key, e.currentTarget.checked)} />
              {f.label}
            </label>
            <span class="spacer" />
            <button class="btn small" disabled={i() === 0} onClick={() => move(i(), -1)}>
              <ArrowUp size={18} aria-hidden="true" />{t('common.up')}
            </button>
            <button class="btn small" disabled={i() === orderedFields().length - 1} onClick={() => move(i(), 1)}>
              <ArrowDown size={18} aria-hidden="true" />{t('common.down')}
            </button>
          </li>
        )}</For>
      </ol>
      <div class="panel-actions"><span class="spacer" /><button class="btn" onClick={p.onClose}>{t('common.done')}</button></div>
    </section>
  )
}
