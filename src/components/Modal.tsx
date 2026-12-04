// An in-app sheet on a native <dialog>: Escape closes it, focus stays inside. Wrap the place that shows it in
// <Transition name="pop"> (solid-transition-group) to get the fade/scale in and out.
import { onMount, Show, type JSX } from 'solid-js'
import { t } from '../i18n'

export function Modal(p: {
  title: string; onClose: () => void; children: JSX.Element; footer?: JSX.Element
  wide?: boolean; narrow?: boolean; class?: string; role?: 'dialog' | 'alertdialog'
  onKeyDown?: (e: KeyboardEvent) => void
}) {
  let el!: HTMLDialogElement
  // a transition group inserts the element a frame after it is created
  const open = () => { if (!el.isConnected) requestAnimationFrame(open); else if (!el.open) el.showModal() }
  onMount(open)
  return (
    <dialog ref={el} class={`modal ${p.wide ? 'wide' : ''} ${p.narrow ? 'narrow' : ''} ${p.class ?? ''}`} aria-label={p.title || undefined}
      role={p.role} onKeyDown={(e) => p.onKeyDown?.(e)}
      onCancel={(e) => { e.preventDefault(); p.onClose() }}>
      <Show when={p.title}>
        <header class="modal-head">
          <h2>{p.title}</h2>
          <Show when={!p.footer}><button class="btn quiet" onClick={p.onClose}>{t('common.close')}</button></Show>
        </header>
      </Show>
      <div class="modal-body">{p.children}</div>
      <Show when={p.footer}><footer class="modal-foot">{p.footer}</footer></Show>
    </dialog>
  )
}
