// Custom confirmation dialog (no native macOS alerts). `confirmDialog` asks; <ConfirmHost/> (mounted once in App) shows it.
// Escape = cancel, Enter = confirm, focus stays inside.
import { createSignal, Show } from 'solid-js'
import { Transition } from 'solid-transition-group'
import { CircleHelp, TriangleAlert } from 'lucide-solid'
import { t } from '../i18n'
import { Modal } from './Modal'

interface Ask { message: string; okLabel?: string; danger?: boolean; resolve: (yes: boolean) => void }
const [asking, setAsking] = createSignal<Ask | null>(null)

export function confirmDialog(message: string, opts: { okLabel?: string; danger?: boolean } = {}): Promise<boolean> {
  asking()?.resolve(false)
  return new Promise((resolve) => setAsking({ message, ...opts, resolve }))
}

export function ConfirmHost() {
  const answer = (yes: boolean) => { asking()?.resolve(yes); setAsking(null) }
  return (
    <Transition name="pop">
      <Show when={asking()} keyed>{(a) => (
        <Modal title="" narrow role="alertdialog" class={a.danger ? 'confirm is-danger' : 'confirm'} onClose={() => answer(false)}
          onKeyDown={(e) => {
            // Enter confirms unless Cancel has the focus
            if (e.key === 'Enter' && !(e.target as HTMLElement).dataset.cancel) { e.preventDefault(); answer(true) }
          }}
          footer={<>
            <button class="btn" data-cancel="1" onClick={() => answer(false)}>{t('common.cancel')}</button>
            <button class={a.danger ? 'btn primary danger' : 'btn primary'} autofocus onClick={() => answer(true)}>
              {a.okLabel ?? t('common.ok')}
            </button>
          </>}>
          <span class="confirm-icon" aria-hidden="true">
            {a.danger ? <TriangleAlert size={22} /> : <CircleHelp size={22} />}
          </span>
          <p class="confirm-text">{a.message}</p>
        </Modal>
      )}</Show>
    </Transition>
  )
}
