// The small set of library icons to pick from; `Library.icon` stores the key.
import { Book, Camera, Car, Film, Folder, Gift, Heart, House, Leaf, Music, Package, Stamp, Star, Users, Utensils, Wrench } from 'lucide-solid'
import { Dynamic } from 'solid-js/web'

export const LIB_ICONS = {
  folder: Folder, book: Book, film: Film, music: Music, users: Users, house: House, star: Star, heart: Heart,
  package: Package, camera: Camera, utensils: Utensils, car: Car, gift: Gift, wrench: Wrench, leaf: Leaf, stamp: Stamp,
}
export type LibIcon = keyof typeof LIB_ICONS

export const LibraryIcon = (p: { icon: string; size?: number }) => (
  <Dynamic component={LIB_ICONS[p.icon as LibIcon] ?? Folder} size={p.size ?? 22} aria-hidden="true" />
)

/** Fixed palette for choice tags; stored by name, unknown values (e.g. "#hex") still work as CSS colors. */
export const PALETTE = ['gray', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink']
export const tagColor = (c: string) => (PALETTE.includes(c) ? `var(--tag-${c})` : c || 'var(--tag-gray)')
