import type { Sky } from '../render/sky'
import type { StarId } from '../engine/destinations'
import { byId as $, esc } from './layout'
import { alcyone, barnard, proxima, russian } from '../astro/star-names'

export { alcyone, barnard, proxima }

export function starLabel(sky: Sky, id: StarId) {
  return (
    russian[id] ??
    sky.named.get(id) ??
    (id.startsWith('gaia') ? 'Gaia DR3 ' + id.slice(5) : 'HYG ' + id.slice(4))
  )
}
export const fields: [StarId, string][] = [
  [alcyone, 'Плеяды'],
  [proxima, 'Проксима'],
  [barnard, 'Звезда Барнарда'],
  ['hyg-32263', 'Сириус'],
  ['hyg-90979', 'Вега'],
  ['hyg-27919', 'Бетельгейзе'],
]
export function defaultField(id: StarId) {
  if (id === alcyone) return 2.45
  if (id === proxima) return 9
  return 24
}
export function findStars(sky: Sky, q: string) {
  const aliases = new Map<StarId, string>([
    [proxima, 'proxima centauri alpha cen c gaia dr3'],
    [barnard, "barnard's star gaia dr3"],
    [alcyone, 'плеяды pleiades m45 m 45'],
    ['hyg-71456', 'alpha centauri a'],
    ['hyg-71453', 'alpha centauri b'],
  ])
  const matches = new Set<StarId>()
  const hyg = /^hyg[ -]?(\d+)$/.exec(q)
  if (hyg) {
    const id = `hyg-${Number(hyg[1])}` as const
    if (sky.find(id)) matches.add(id)
    return matches
  }
  for (const id of [proxima, barnard, ...sky.named.keys()] as StarId[]) {
    const keywords = [russian[id], sky.named.get(id), aliases.get(id)].join(' ').toLowerCase()
    if (keywords.includes(q)) matches.add(id)
    if (matches.size === 30) break
  }
  return matches
}

// Keep the selected source identifiable even in a dense field. Skip labels
// which collide or would be covered by the controls.
export function markStars(
  sky: Sky,
  selected: StarId,
  bright: boolean,
  gaia: boolean,
  choose: (id: StarId) => void,
) {
  const container = $('sky-markers')
  const used: { x: number; y: number; w: number }[] = []
  const ids = new Set<StarId>([selected])
  if (bright) for (const id of sky.named.keys()) ids.add(id)
  const shown = new Set<string>()
  for (const id of ids) {
    if (used.length >= 13) break
    const star = sky.find(id)
    if (!star || ('g' in star ? !gaia : !bright)) continue
    const spot = sky.project(star)
    if (!spot) continue
    const { x, y } = spot
    const target = id === selected
    const name = starLabel(sky, id)
    const w = target ? 36 : 8 * name.length + 25
    if (x < innerWidth * 0.255 || x + w > innerWidth - 75 || y < 108 || y > innerHeight - 172) continue
    if (used.some((p) => Math.abs(p.y - y) < 27 && x < p.x + p.w + 10 && x + w > p.x - 10)) continue
    used.push({ x, y, w })
    shown.add(id)
    const key = 'sky-' + id
    let el = $(key)
    if (!el) {
      el = document.createElement('button')
      el.id = key
      el.setAttribute('aria-label', name)
      el.onclick = () => choose(id)
      container.appendChild(el)
    }
    const kind = target ? 'aim' : 'nearby'
    if (el.className !== kind) {
      el.className = kind
      el.innerHTML = target ? '<i></i>' : esc(name)
    }
    el.style.transform = `translate3d(${x}px,${y}px,0)`
  }
  for (const node of Array.from(container.children)) {
    if (!shown.has(node.id.slice(4))) node.remove()
  }
}
