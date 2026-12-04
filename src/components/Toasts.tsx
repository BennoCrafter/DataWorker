// Messages at the bottom ("Record deleted — Undo"), gone after a few seconds.
import { For, Show } from 'solid-js'
import { TransitionGroup } from 'solid-transition-group'
import { X } from 'lucide-solid'
import { dismiss, toasts } from '../state'
import { t } from '../i18n'

export function Toasts() {
  return (
    <div class="toasts" role="status" aria-live="polite">
      <TransitionGroup name="toast">
        <For each={toasts()}>{(x) => (
          <div class="toast">
            <span>{x.text}</span>
            <Show when={x.action}>{(a) => (
              <button class="btn primary" onClick={() => { dismiss(x.id); a().run() }}>{a().label}</button>
            )}</Show>
            <button class="btn icon" aria-label={t('common.close')} title={t('common.close')} onClick={() => dismiss(x.id)}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}</For>
      </TransitionGroup>
    </div>
  )
}
