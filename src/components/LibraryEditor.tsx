// "New library" and "Edit fields": name, icon, and the list of fields with their types and choices.
import { createSignal, For, Index, Show } from 'solid-js'
import { createStore, produce } from 'solid-js/store'
import { ask } from '@tauri-apps/plugin-dialog'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-solid'
import * as api from '../lib/native'
import type { Field, FieldType } from '../lib/native'
import { fail, lib, refreshLibraries, selectLibrary, setLib } from '../state'
import { t, type Key } from '../i18n'
import { LIB_ICONS, LibraryIcon, PALETTE, tagColor, type LibIcon } from '../icons'
import { Modal } from './Modal'

const TYPES: FieldType[] = ['text', 'note', 'number', 'currency', 'date', 'boolean', 'choice', 'rating', 'attachment', 'url', 'phone', 'email']

export function LibraryEditor(p: { mode: 'new' | 'edit'; onClose: () => void }) {
  const current = p.mode === 'edit' ? lib() : null
  const [name, setName] = createSignal(current?.name ?? '')
  const [icon, setIcon] = createSignal(current?.icon ?? 'folder')
  const [fields, setFields] = createStore<Field[]>(
    structuredClone(current?.fields ?? [{ key: '', label: t('editor.defaultField'), type: 'text' as FieldType }]))
  const [error, setError] = createSignal('')

  const move = (i: number, by: number) => setFields(produce((l) => { const [f] = l.splice(i, 1); l.splice(i + by, 0, f) }))
  const remove = async (i: number) => {
    const f = fields[i]
    // only fields that already hold values need the warning
    if (f.key && !(await ask(t('confirm.removeField', { name: f.label }),
      { kind: 'warning', okLabel: t('editor.removeField'), cancelLabel: t('common.cancel') }))) return
    setFields(produce((l) => l.splice(i, 1)))
  }

  const saveIt = async () => {
    const clean = fields.map((f) => ({ ...f, label: f.label.trim(), options: f.type === 'choice' ? (f.options ?? []).filter((o) => o.label.trim()) : undefined }))
    if (!name().trim()) return setError(t('error.nameRequired'))
    if (clean.length === 0 || clean.some((f) => !f.label)) return setError(t('error.fieldNames'))
    try {
      if (p.mode === 'new') {
        const l = await api.createLibrary(name().trim(), icon(), clean)
        await refreshLibraries()
        await selectLibrary(l.id)
      } else {
        setLib(await api.updateLibrary(current!.id, { name: name().trim(), icon: icon(), fields: clean }))
        await refreshLibraries()
      }
      p.onClose()
    } catch (e) { fail(e) }
  }

  return (
    <Modal wide title={t(p.mode === 'new' ? 'editor.newTitle' : 'editor.editTitle')} onClose={p.onClose}
      footer={<>
        <Show when={error()}><p class="error" role="alert">{error()}</p></Show>
        <span class="spacer" />
        <button class="btn" onClick={p.onClose}>{t('common.cancel')}</button>
        <button class="btn primary" onClick={saveIt}>{t(p.mode === 'new' ? 'common.create' : 'common.save')}</button>
      </>}>
      <div class="form-row">
        <label for="lib-name">{t('editor.name')}</label>
        <input id="lib-name" class="input" value={name()} onInput={(e) => setName(e.currentTarget.value)} autofocus />
      </div>

      <fieldset class="icon-picker">
        <legend>{t('editor.icon')}</legend>
        <For each={Object.keys(LIB_ICONS) as LibIcon[]}>{(key) => (
          <button type="button" class="icon-choice" aria-pressed={icon() === key} aria-label={key} onClick={() => setIcon(key)}>
            <LibraryIcon icon={key} size={26} />
          </button>
        )}</For>
      </fieldset>

      <h3>{t('editor.fields')}</h3>
      <ol class="field-list">
        <Index each={fields}>{(f, i) => (
          <li class="field-item">
            <div class="field-main">
              <label class="sr-only" for={`fl-${i}`}>{t('editor.fieldName')}</label>
              <input id={`fl-${i}`} class="input" placeholder={t('editor.fieldName')} value={f().label}
                onInput={(e) => setFields(i, 'label', e.currentTarget.value)} />
              <label class="sr-only" for={`ft-${i}`}>{t('editor.fieldType')}</label>
              <select id={`ft-${i}`} class="input" value={f().type} onChange={(e) => setFields(i, 'type', e.currentTarget.value as FieldType)}>
                <For each={TYPES}>{(ty) => <option value={ty}>{t(`type.${ty}` as Key)}</option>}</For>
              </select>
              <button type="button" class="btn small" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp size={18} aria-hidden="true" />{t('common.up')}
              </button>
              <button type="button" class="btn small" disabled={i === fields.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown size={18} aria-hidden="true" />{t('common.down')}
              </button>
              <button type="button" class="btn small danger" onClick={() => remove(i)}>
                <Trash2 size={18} aria-hidden="true" />{t('editor.removeField')}
              </button>
            </div>
            <Show when={f().type === 'choice'}>
              <div class="choices">
                <span class="hint">{t('editor.choices')}</span>
                <Index each={f().options ?? []}>{(o, j) => (
                  <div class="choice-row">
                    <span class="tag" style={{ '--tag': tagColor(o().color) }}>{o().label || '…'}</span>
                    <input class="input" aria-label={t('editor.choiceName')} value={o().label}
                      onInput={(e) => setFields(i, 'options', j, 'label', e.currentTarget.value)} />
                    <div class="swatches" role="radiogroup" aria-label={t('editor.color')}>
                      <For each={PALETTE}>{(c) => (
                        <button type="button" class="swatch" role="radio" aria-checked={o().color === c} aria-label={c}
                          style={{ background: tagColor(c) }} onClick={() => setFields(i, 'options', j, 'color', c)} />
                      )}</For>
                    </div>
                    <button type="button" class="btn small" onClick={() => setFields(i, 'options', (l) => l!.filter((_, k) => k !== j))}>
                      {t('common.remove')}
                    </button>
                  </div>
                )}</Index>
                <button type="button" class="btn small" onClick={() => setFields(i, 'options', (l) => [...(l ?? []), { label: '', color: PALETTE[(l?.length ?? 0) % PALETTE.length] }])}>
                  <Plus size={18} aria-hidden="true" />{t('editor.addChoice')}
                </button>
              </div>
            </Show>
          </li>
        )}</Index>
      </ol>
      <button type="button" class="btn" onClick={() => setFields(fields.length, { key: '', label: '', type: 'text' })}>
        <Plus size={20} aria-hidden="true" />{t('editor.addField')}
      </button>
    </Modal>
  )
}
