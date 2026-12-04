// Settings: language, look, text size, updates, where the data lives.
import { createSignal, For, Show } from 'solid-js'
import { revealItemInDir } from '@tauri-apps/plugin-opener'
import { prefs, setPref, type Prefs } from '../prefs'
import { fail, info } from '../state'
import { checkForUpdate, checking } from '../update'
import { t, type Key } from '../i18n'
import { isMac } from '../lib/env'
import { Modal } from './Modal'

/** A row of big buttons where exactly one is chosen. */
function Choice<K extends 'language' | 'appearance' | 'textSize'>(p: { pref: K; label: Key; options: [Prefs[K], Key | string][] }) {
  return (
    <fieldset class="setting">
      <legend>{t(p.label)}</legend>
      <div class="segmented">
        <For each={p.options}>{([value, label]) => (
          <button class="btn" aria-pressed={prefs[p.pref] === value} onClick={() => setPref(p.pref, value)}>
            {label.includes('.') ? t(label as Key) : label}
          </button>
        )}</For>
      </div>
    </fieldset>
  )
}

export function Settings(p: { onClose: () => void }) {
  const [details, setDetails] = createSignal(false)
  return (
    <Modal title={t('settings.title')} onClose={p.onClose}>
      <Choice pref="language" label="settings.language" options={[['system', 'settings.system'], ['de', 'Deutsch'], ['en', 'English']]} />
      <Choice pref="appearance" label="settings.appearance" options={[['system', 'settings.system'], ['light', 'settings.light'], ['dark', 'settings.dark']]} />
      <Choice pref="textSize" label="settings.textSize" options={[['normal', 'settings.normal'], ['large', 'settings.large'], ['xlarge', 'settings.xlarge']]} />
      <label class="check setting">
        <input type="checkbox" checked={prefs.contrast} onChange={(e) => setPref('contrast', e.currentTarget.checked)} />
        {t('settings.contrast')}
      </label>

      <fieldset class="setting">
        <legend>{t('settings.updates')}</legend>
        <div class="row">
          <button class="btn" disabled={checking()} onClick={() => checkForUpdate(true)}>
            {t(checking() ? 'update.checking' : 'update.checkNow')}
          </button>
          <label class="check">
            <input type="checkbox" checked={prefs.autoUpdate} onChange={(e) => setPref('autoUpdate', e.currentTarget.checked)} />
            {t('settings.autoUpdate')}
          </label>
        </div>
      </fieldset>

      <fieldset class="setting">
        <legend>{t('settings.dataFolder')}</legend>
        <p class="path">{info().dataDir}</p>
        <button class="btn" onClick={() => revealItemInDir(info().dataDir).catch(fail)}>
          {t(isMac ? 'common.showInFinder' : 'common.showFile')}
        </button>
      </fieldset>

      <button class="btn quiet small" aria-expanded={details()} onClick={() => setDetails(!details())}>{t('settings.details')}</button>
      <Show when={details()}><p class="hint">{t('settings.version', { version: info().version })}</p></Show>
    </Modal>
  )
}
