// Settings: language, look, text size, updates, where the data lives. A compact sheet of grouped rows.
import { For } from 'solid-js'
import { revealItemInDir } from '@tauri-apps/plugin-opener'
import { ChevronRight } from 'lucide-solid'
import { prefs, setPref, type Prefs } from '../prefs'
import { backupNow, fail, info } from '../state'
import { checkForUpdate, checking } from '../update'
import { t, type Key } from '../i18n'
import { isMac } from '../lib/env'
import { Modal } from './Modal'

/** A segmented control where exactly one is chosen. */
function Choice<K extends 'language' | 'appearance' | 'textSize'>(p: { pref: K; label: Key; options: [Prefs[K], Key | string][] }) {
  return (
    <div class="settings-row">
      <span class="label" id={`l-${p.pref}`}>{t(p.label)}</span>
      <div class="segmented" role="group" aria-labelledby={`l-${p.pref}`}>
        <For each={p.options}>{([value, label]) => (
          <button class="btn" aria-pressed={prefs[p.pref] === value} onClick={() => setPref(p.pref, value)}>
            {label.includes('.') ? t(label as Key) : label}
          </button>
        )}</For>
      </div>
    </div>
  )
}

function Toggle(p: { pref: 'contrast' | 'autoUpdate' | 'autoBackup'; label: Key }) {
  return (
    <label class="settings-row">
      <span class="label">{t(p.label)}</span>
      <input type="checkbox" role="switch" class="switch" checked={prefs[p.pref]} onChange={(e) => setPref(p.pref, e.currentTarget.checked)} />
    </label>
  )
}

function Number(p: { pref: 'backupDays' | 'backupKeep'; label: Key; unit: Key; options: number[] }) {
  return (
    <label class="settings-row">
      <span class="label">{t(p.label)}</span>
      <select class="input" value={prefs[p.pref]} onChange={(e) => setPref(p.pref, +e.currentTarget.value)}>
        <For each={p.options}>{(n) => <option value={n}>{t(p.unit, { count: n })}</option>}</For>
      </select>
    </label>
  )
}

export function Settings(p: { onClose: () => void }) {
  return (
    <Modal title={t('settings.title')} onClose={p.onClose}
      footer={<><span class="spacer" /><button class="btn primary" onClick={p.onClose}>{t('common.done')}</button></>}>
      <div class="settings-group">
        <Choice pref="language" label="settings.language" options={[['system', 'settings.system'], ['de', 'Deutsch'], ['en', 'English']]} />
        <Choice pref="appearance" label="settings.appearance" options={[['system', 'settings.system'], ['light', 'settings.light'], ['dark', 'settings.dark']]} />
        <Choice pref="textSize" label="settings.textSize" options={[['normal', 'settings.normal'], ['large', 'settings.large'], ['xlarge', 'settings.xlarge']]} />
        <Toggle pref="contrast" label="settings.contrast" />
      </div>

      <div class="settings-group">
        <Toggle pref="autoUpdate" label="settings.autoUpdate" />
        <div class="settings-row">
          <span class="label">{t('settings.updates')}</span>
          <button class="btn" disabled={checking()} onClick={() => checkForUpdate(true)}>
            {t(checking() ? 'update.checking' : 'update.checkNow')}
          </button>
        </div>
        <div class="settings-row path-row">
          <span class="label">{t('settings.dataFolder')}</span>
          <span class="path" title={info().dataDir}><bdi>{info().dataDir}</bdi></span>
          <button class="btn" onClick={() => revealItemInDir(info().dataDir).catch(fail)}>
            {t(isMac ? 'common.showInFinder' : 'common.showFile')}
          </button>
        </div>
      </div>

      <div class="settings-group">
        <Toggle pref="autoBackup" label="backup.auto" />
        <Number pref="backupDays" label="backup.every" unit="backup.days" options={[1, 3, 7, 14, 30]} />
        <Number pref="backupKeep" label="backup.keep" unit="backup.count" options={[3, 5, 10, 20, 50]} />
        <div class="settings-row">
          <span class="label">{t('backup.folder')}</span>
          <span class="spacer" />
          <button class="btn" onClick={() => revealItemInDir(`${info().dataDir}/backups`).catch(() => revealItemInDir(info().dataDir).catch(fail))}>
            {t(isMac ? 'common.showInFinder' : 'common.showFile')}
          </button>
          <button class="btn" onClick={backupNow}>{t('backup.now')}</button>
        </div>
      </div>

      <details class="about">
        <summary><ChevronRight size={16} aria-hidden="true" />{t('settings.details')}</summary>
        <p>DataWorker · {t('settings.version', { version: info().version })}</p>
      </details>
    </Modal>
  )
}
