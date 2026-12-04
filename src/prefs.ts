// Settings remembered between launches (localStorage of the app's webview).
import { createStore } from 'solid-js/store'
import { isDesktop } from './lib/env'

export interface Prefs {
  language: 'system' | 'de' | 'en'
  appearance: 'system' | 'light' | 'dark'
  textSize: 'normal' | 'large' | 'xlarge'
  contrast: boolean
  autoUpdate: boolean
  autoBackup: boolean
  /** days between automatic backups */
  backupDays: number
  /** how many backups to keep */
  backupKeep: number
  /** px; null = default width */
  sidebarWidth: number | null
  /** library ids in the user's sidebar order; libraries not in it go last */
  libraryOrder: string[]
}

const DEFAULTS: Prefs = { language: 'system', appearance: 'system', textSize: 'normal', contrast: false, autoUpdate: true, autoBackup: true, backupDays: 7, backupKeep: 10, sidebarWidth: null, libraryOrder: [] }
const load = (): Prefs => {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('prefs') ?? '{}') } } catch { return DEFAULTS }
}

const [prefs, setPrefs] = createStore<Prefs>(load())
export { prefs }

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  setPrefs(key, value as never)
  try { localStorage.setItem('prefs', JSON.stringify(prefs)) } catch { /* not remembered */ }
  applyPrefs()
}

const SIZES = { normal: '17px', large: '20px', xlarge: '23px' }

export async function applyPrefs() {
  const root = document.documentElement
  if (prefs.appearance === 'system') delete root.dataset.theme
  else root.dataset.theme = prefs.appearance
  root.dataset.contrast = prefs.contrast ? 'high' : ''
  root.style.fontSize = SIZES[prefs.textSize]
  if (prefs.sidebarWidth) root.style.setProperty('--sidebar-w', `${prefs.sidebarWidth}px`)
  else root.style.removeProperty('--sidebar-w')
  if (isDesktop) {
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    await getCurrentWindow().setTheme(prefs.appearance === 'system' ? null : prefs.appearance).catch(() => {})
  }
}
