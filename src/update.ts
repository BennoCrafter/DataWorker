// App updates from GitHub releases via the Tauri updater; the banner shows `available`.
import { createSignal } from 'solid-js'
import type { Update } from '@tauri-apps/plugin-updater'
import { isDesktop } from './lib/env'
import { fail, toast } from './state'
import { t } from './i18n'

export const [available, setAvailable] = createSignal<Update | null>(null)
/** 0..1 while downloading, null otherwise. */
export const [progress, setProgress] = createSignal<number | null>(null)
export const [checking, setChecking] = createSignal(false)

/** `manual`: the user asked, so also say when there is nothing new or the check failed. */
export async function checkForUpdate(manual: boolean) {
  if (!isDesktop) return manual && toast(t('update.upToDate'))
  setChecking(true)
  try {
    const u = await (await import('@tauri-apps/plugin-updater')).check()
    if (u) setAvailable(u)
    else if (manual) toast(t('update.upToDate'))
  } catch (e) {
    if (manual) fail(e)
  } finally { setChecking(false) }
}

export async function installUpdate() {
  const u = available()
  if (!u) return
  let total = 0, done = 0
  setProgress(0)
  try {
    await u.downloadAndInstall((e) => {
      if (e.event === 'Started') total = e.data.contentLength ?? 0
      else if (e.event === 'Progress') { done += e.data.chunkLength; if (total) setProgress(done / total) }
      else setProgress(1)
    })
    await (await import('@tauri-apps/plugin-process')).relaunch()
  } catch (e) { setProgress(null); fail(e) }
}

export function later() {
  available()?.close().catch(() => {})
  setAvailable(null)
}
