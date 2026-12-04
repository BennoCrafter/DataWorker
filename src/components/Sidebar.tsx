// The list of libraries on the left, with New / Import / Settings below.
import { For } from 'solid-js'
import { FileUp, Plus, Settings } from 'lucide-solid'
import { importCsv, lib, libraries, selectLibrary, setDialog } from '../state'
import { t } from '../i18n'
import { LibraryIcon } from '../icons'

export function Sidebar() {
  return (
    <nav class="sidebar" aria-label={t('sidebar.title')}>
      <div class="sidebar-top" data-tauri-drag-region />
      <h2 class="sidebar-title">{t('sidebar.title')}</h2>
      <ul class="lib-list">
        <For each={libraries()}>{(l) => (
          <li>
            <button class="lib-item" aria-current={lib()?.id === l.id ? 'page' : undefined} onClick={() => selectLibrary(l.id)}>
              <LibraryIcon icon={l.icon} />
              <span class="lib-name">{l.name}</span>
              <span class="lib-count" aria-label={t('library.count', { count: l.recordCount })}>{l.recordCount}</span>
            </button>
          </li>
        )}</For>
      </ul>
      <div class="sidebar-actions">
        <button class="btn" onClick={() => setDialog('new-library')}><Plus size={20} aria-hidden="true" />{t('library.new')}</button>
        <button class="btn" onClick={importCsv}><FileUp size={20} aria-hidden="true" />{t('library.import')}</button>
        <button class="btn" onClick={() => setDialog('settings')}><Settings size={20} aria-hidden="true" />{t('settings.title')}</button>
      </div>
    </nav>
  )
}
