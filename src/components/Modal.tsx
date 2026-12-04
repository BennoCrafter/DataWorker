// A native <dialog>: Escape closes it, focus stays inside.
import { onMount, type JSX } from 'solid-js'
import { t } from '../i18n'

export function Modal(p: { title: string; onClose: () => void; children: JSX.Element; footer?: JSX.Element; wide?: boolean }) {
  let el!: HTMLDialogElement
  onMount(() => el.showModal())
  return (
    <dialog ref={el} class={p.wide ? 'modal wide' : 'modal'} aria-label={p.title}
      onCancel={(e) => { e.preventDefault(); p.onClose() }}>
      <header class="modal-head">
        <h2>{p.title}</h2>
        <button class="btn" onClick={p.onClose}>{t('common.close')}</button>
      </header>
      <div class="modal-body">{p.children}</div>
      {p.footer && <footer class="modal-foot">{p.footer}</footer>}
    </dialog>
  )
}
