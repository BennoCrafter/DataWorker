// A big banner across the top when a new version is ready to install.
import { Show } from 'solid-js'
import { available, installUpdate, later, progress } from '../update'
import { t } from '../i18n'

export function UpdateBanner() {
  return (
    <Show when={available()}>{(u) => (
      <div class="update-banner" role="alert">
        <strong>{t('update.available', { version: u().version })}</strong>
        <Show when={progress() !== null} fallback={<>
          <button class="btn primary" onClick={installUpdate}>{t('update.now')}</button>
          <button class="btn" onClick={later}>{t('update.later')}</button>
        </>}>
          <span>{t('update.installing')}</span>
          <progress max="1" value={progress() ?? 0} aria-label={t('update.installing')} />
        </Show>
      </div>
    )}</Show>
  )
}
