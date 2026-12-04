import { createEffect, Match, onCleanup, onMount, Show, Switch } from 'solid-js'
import { Transition } from 'solid-transition-group'
import { FileUp, LibraryBig, Plus } from 'lucide-solid'
import type { MenuCommand } from './lib/native'
import { isDesktop } from './lib/env'
import { dialog, exportCsv, importCsv, lib, loaded, newRecord, setDialog, startup, view, libraries } from './state'
import { checkForUpdate } from './update'
import { prefs } from './prefs'
import { lang, t } from './i18n'
import { Sidebar } from './components/Sidebar'
import { Toolbar } from './components/Toolbar'
import { TableView } from './components/TableView'
import { FormView } from './components/FormView'
import { CardsView } from './components/CardsView'
import { LibraryEditor } from './components/LibraryEditor'
import { Settings } from './components/Settings'
import { Toasts } from './components/Toasts'
import { UpdateBanner } from './components/UpdateBanner'
import { ConfirmHost } from './components/Confirm'

function onMenu(cmd: MenuCommand) {
  switch (cmd) {
    case 'new-library': return setDialog('new-library')
    case 'new-record': return newRecord()
    case 'import-csv': return importCsv()
    case 'export-csv': return exportCsv()
    case 'settings': return setDialog('settings')
    case 'check-updates': return checkForUpdate(true)
    case 'find': return document.getElementById('search')?.focus()
  }
}

export function App() {
  createEffect(() => (document.documentElement.lang = lang()))
  onMount(async () => {
    await startup()
    if (isDesktop && prefs.autoUpdate) checkForUpdate(false)
  })
  if (isDesktop) {
    const off = import('@tauri-apps/api/event').then(({ listen }) => listen<MenuCommand>('menu', (e) => onMenu(e.payload)))
    onCleanup(() => off.then((f) => f()))
  }

  return (
    <div class="app">
      <Sidebar />
      <main class="main">
        <UpdateBanner />
        <Show when={loaded()}>
          <Switch>
            <Match when={libraries().length === 0}>
              <div class="empty" data-tauri-drag-region>
                <span class="empty-icon" aria-hidden="true"><LibraryBig size={36} /></span>
                <h1>{t('empty.welcome')}</h1>
                <p>{t('empty.welcomeText')}</p>
                <div class="row">
                  <button class="btn big" onClick={importCsv}><FileUp size={22} aria-hidden="true" />{t('library.import')}</button>
                  <button class="btn primary big" onClick={() => setDialog('new-library')}><Plus size={22} aria-hidden="true" />{t('empty.createFirst')}</button>
                </div>
              </div>
            </Match>
            <Match when={!lib()}>
              <div class="empty" data-tauri-drag-region><p>{t('empty.pickLibrary')}</p></div>
            </Match>
            <Match when={lib()}>
              <Toolbar />
              <div class="content">
                <Transition name="fade" mode="outin">
                  <Show when={lib()!.records.length} fallback={
                    <div class="empty">
                      <p>{t('empty.noRecords')}</p>
                      <button class="btn primary big" onClick={newRecord}><Plus size={22} aria-hidden="true" />{t('empty.addFirst')}</button>
                    </div>
                  }>
                    <Switch>
                      <Match when={view() === 'table'}><TableView /></Match>
                      <Match when={view() === 'form'}><FormView /></Match>
                      <Match when={view() === 'cards'}><CardsView /></Match>
                    </Switch>
                  </Show>
                </Transition>
              </div>
            </Match>
          </Switch>
        </Show>
      </main>
      <Transition name="pop">
        <Switch>
          <Match when={dialog() === 'settings'}><Settings onClose={() => setDialog(null)} /></Match>
          <Match when={dialog() === 'new-library'}><LibraryEditor mode="new" onClose={() => setDialog(null)} /></Match>
          <Match when={dialog() === 'edit-fields' && lib()}><LibraryEditor mode="edit" onClose={() => setDialog(null)} /></Match>
        </Switch>
      </Transition>
      <ConfirmHost />
      <Toasts />
    </div>
  )
}
