// Messages at the bottom ("Record deleted — Undo"), gone after a few seconds.
import { For, Show } from 'solid-js'
import { dismiss, toasts } from '../state'
import { t } from '../i18n'

export function Toasts() {
  return (
    <div class="toasts" role="status" aria-live="polite">
      <For each={toasts()}>{(x) => (
        <div class="toast">
          <span>{x.text}</span>
          <Show when={x.action}>{(a) => (
            <button class="btn primary" onClick={() => { dismiss(x.id); a().run() }}>{a().label}</button>
          )}</Show>
          <button class="btn quiet" onClick={() => dismiss(x.id)}>{t('common.close')}</button>
        </div>
      )}</For>
    </div>
  )
}
