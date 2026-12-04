// A grid of cards: title, first picture, a few more values. Clicking a card opens it in the Form view.
import { For, Show } from 'solid-js'
import { TransitionGroup } from 'solid-transition-group'
import type { DataRecord } from '../lib/native'
import { isHidden, orderedFields, recordTitle, rows, setFormId, setView } from '../state'
import { FieldValue, fileSrc, isImage } from './Field'

export function CardsView() {
  const fields = () => orderedFields().filter((f) => !isHidden(f.key))
  const picture = (r: DataRecord) => {
    const f = fields().find((f) => f.type === 'attachment' && isImage(r.values[f.key] ?? ''))
    return f && r.values[f.key]
  }
  const titleKey = () => fields().find((f) => f.type === 'text')?.key
  const more = () => fields().filter((f) => f.key !== titleKey() && f.type !== 'attachment' && f.type !== 'note').slice(0, 3)

  return (
    <div class="cards">
      <TransitionGroup name="item">
      <For each={rows()}>{(r) => (
        <button class="card" onClick={() => { setFormId(r.id); setView('form') }}>
          <Show when={picture(r)}>{(name) => <img class="card-img" src={fileSrc(name())} alt="" />}</Show>
          <span class="card-title">{recordTitle(r)}</span>
          <For each={more()}>{(f) => (
            <Show when={r.values[f.key]}>
              <span class="card-line"><span class="card-label">{f.label}</span> <FieldValue field={f} value={r.values[f.key]} /></span>
            </Show>
          )}</For>
        </button>
      )}</For>
      </TransitionGroup>
    </div>
  )
}
