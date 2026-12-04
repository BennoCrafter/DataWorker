// A slim bar across the top when a new version is ready to install; slides down.
import { Show } from 'solid-js'
import { Transition } from 'solid-transition-group'
import { CircleArrowDown } from 'lucide-solid'
import { available, installUpdate, later, progress } from '../update'
import { t } from '../i18n'

export function UpdateBanner() {
  return (
    <Transition name="drop">
      <Show when={available()}>{(u) => (
        <div class="update-banner" role="alert">
          <CircleArrowDown size={22} aria-hidden="true" />
          <strong>{t('update.available', { version: u().version })}</strong>
          <Show when={progress() !== null} fallback={<>
            <button class="btn quiet" onClick={later}>{t('update.later')}</button>
            <button class="btn primary" onClick={installUpdate}>{t('update.now')}</button>
          </>}>
            <span>{t('update.installing')}</span>
            <progress max="1" value={progress() ?? 0} aria-label={t('update.installing')} />
          </Show>
        </div>
      )}</Show>
    </Transition>
  )
}
