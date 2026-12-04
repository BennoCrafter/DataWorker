// How each field type is shown (FieldValue) and edited (FieldInput). Values are always strings.
import { For, Match, Show, Switch } from 'solid-js'
import { convertFileSrc } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { openUrl } from '@tauri-apps/plugin-opener'
import { Star } from 'lucide-solid'
import { addAttachment, attachmentPath, type Field } from '../lib/native'
import { fail, info, lib } from '../state'
import { lang, t } from '../i18n'
import { parseNum } from '../filter'
import { tagColor } from '../icons'

const IMAGE = /\.(png|jpe?g|gif|webp|heic|bmp|svg|avif)$/i
export const isImage = (name: string) => IMAGE.test(name)
export const fileSrc = (name: string) => convertFileSrc(attachmentPath(info(), lib()!.id, name))

export function formatValue(field: Field, v: string): string {
  if (!v) return ''
  if (field.type === 'currency') {
    const n = parseNum(v)
    // shortcut: always euros; add a currency setting if someone needs another
    return isNaN(n) ? v : new Intl.NumberFormat(lang(), { style: 'currency', currency: 'EUR' }).format(n)
  }
  if (field.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v))
    return new Date(`${v}T00:00`).toLocaleDateString(lang(), { dateStyle: 'medium' })
  if (field.type === 'boolean') return v === 'true' ? t('common.yes') : ''
  return v
}

const linkFor = (field: Field, v: string) =>
  field.type === 'email' ? `mailto:${v}` : field.type === 'phone' ? `tel:${v.replace(/\s/g, '')}`
    : /^[a-z]+:/i.test(v) ? v : `https://${v}`

/** A value for reading: formatted, links clickable, pictures and tags shown. */
export function FieldValue(p: { field: Field; value: string }) {
  return (
    <Switch fallback={<span class="value">{formatValue(p.field, p.value)}</span>}>
      <Match when={!p.value}>{null}</Match>
      <Match when={['url', 'email', 'phone'].includes(p.field.type)}>
        <a href={linkFor(p.field, p.value)} class="value link"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); openUrl(linkFor(p.field, p.value)).catch(fail) }}>
          {p.value}
        </a>
      </Match>
      <Match when={p.field.type === 'choice'}>
        <span class="tag" style={{ '--tag': tagColor(p.field.options?.find((o) => o.label === p.value)?.color ?? '') }}>{p.value}</span>
      </Match>
      <Match when={p.field.type === 'rating'}>
        <span class="stars" role="img" aria-label={t('rating.label', { n: p.value })}>
          <For each={[1, 2, 3, 4, 5]}>{(n) => <Star size={18} class={n <= Number(p.value) ? 'on' : ''} aria-hidden="true" />}</For>
        </span>
      </Match>
      <Match when={p.field.type === 'attachment'}>
        <Show when={isImage(p.value)} fallback={<span class="value">{p.value}</span>}>
          <img class="thumb" src={fileSrc(p.value)} alt={p.value} />
        </Show>
      </Match>
    </Switch>
  )
}

/** An editor for one value. Text-like inputs save on Enter or when leaving the field; Escape undoes the typing. */
export function FieldInput(p: { field: Field; value: string; onSave: (v: string) => void; onCancel?: () => void; autofocus?: boolean; id?: string }) {
  let cancelled = false
  const keys = (e: KeyboardEvent & { currentTarget: HTMLInputElement | HTMLTextAreaElement }) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      cancelled = true
      e.currentTarget.value = p.value
      p.onCancel?.()
    } else if (e.key === 'Enter' && e.currentTarget.tagName === 'INPUT') {
      e.preventDefault()
      e.currentTarget.blur()
    }
  }
  const blur = (e: { currentTarget: HTMLInputElement | HTMLTextAreaElement }) => {
    if (cancelled) { cancelled = false; return }
    p.onSave(e.currentTarget.value)
  }
  const focus = (el: HTMLElement) => { if (p.autofocus) queueMicrotask(() => el.focus()) }
  const type = () => ({ url: 'url', email: 'email', phone: 'tel', date: 'date' } as Record<string, string>)[p.field.type] ?? 'text'

  return (
    <Switch fallback={
      <input ref={focus} id={p.id} class="input" type={type()} value={p.value} onKeyDown={keys} onBlur={blur}
        inputMode={['number', 'currency'].includes(p.field.type) ? 'decimal' : undefined} />
    }>
      <Match when={p.field.type === 'note'}>
        <textarea ref={focus} id={p.id} class="input" rows={4} value={p.value} onKeyDown={keys} onBlur={blur} />
      </Match>
      <Match when={p.field.type === 'boolean'}>
        <label class="check">
          <input ref={focus} id={p.id} type="checkbox" checked={p.value === 'true'}
            onChange={(e) => p.onSave(e.currentTarget.checked ? 'true' : '')}
            onKeyDown={(e) => e.key === 'Escape' && p.onCancel?.()} />
          {t('common.yes')}
        </label>
      </Match>
      <Match when={p.field.type === 'choice'}>
        <select ref={focus} id={p.id} class="input" value={p.value} onChange={(e) => p.onSave(e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Escape' && p.onCancel?.()}>
          <option value="">—</option>
          <For each={p.field.options ?? []}>{(o) => <option value={o.label}>{o.label}</option>}</For>
          {/* keep an imported value that isn't one of the options */}
          <Show when={p.value && !p.field.options?.some((o) => o.label === p.value)}><option value={p.value}>{p.value}</option></Show>
        </select>
      </Match>
      <Match when={p.field.type === 'rating'}>
        <RatingInput value={p.value} onSave={p.onSave} autofocus={p.autofocus} />
      </Match>
      <Match when={p.field.type === 'attachment'}>
        <AttachmentInput value={p.value} onSave={p.onSave} />
      </Match>
    </Switch>
  )
}

function RatingInput(p: { value: string; onSave: (v: string) => void; autofocus?: boolean }) {
  return (
    <div class="rating-input" role="group" aria-label={t('rating.label', { n: p.value || '0' })}>
      <For each={[1, 2, 3, 4, 5]}>{(n) => (
        <button type="button" class="star-btn" aria-label={t('rating.set', { n })} aria-pressed={n <= Number(p.value)}
          ref={(el) => n === 1 && p.autofocus && queueMicrotask(() => el.focus())}
          onClick={() => p.onSave(String(n))}>
          <Star size={26} class={n <= Number(p.value) ? 'on' : ''} aria-hidden="true" />
        </button>
      )}</For>
      <button type="button" class="btn small" onClick={() => p.onSave('')}>{t('rating.clear')}</button>
    </div>
  )
}

function AttachmentInput(p: { value: string; onSave: (v: string) => void }) {
  const choose = async () => {
    const path = await open({ multiple: false, directory: false })
    if (!path) return
    try { p.onSave(await addAttachment(lib()!.id, path)) } catch (e) { fail(e) }
  }
  return (
    <div class="attachment-input">
      <Show when={p.value}>
        <Show when={isImage(p.value)} fallback={<span class="value">{p.value}</span>}>
          <img class="preview" src={fileSrc(p.value)} alt={p.value} />
        </Show>
      </Show>
      <button type="button" class="btn" onClick={choose}>{t('attachment.choose')}</button>
      <Show when={p.value}><button type="button" class="btn" onClick={() => p.onSave('')}>{t('attachment.remove')}</button></Show>
    </div>
  )
}
