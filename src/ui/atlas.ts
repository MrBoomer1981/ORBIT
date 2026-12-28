import {
  Orbit,
  Sun,
  Moon,
  Globe,
  Telescope,
  Satellite,
  Rocket,
  Mountain,
  Eclipse,
  ChevronRight,
  Star,
} from 'lucide'
import { planets } from '../astro/planets'
import { visitors } from '../astro/visitors'
import {
  isDeep,
  isMap,
  isPlanet,
  isStar,
  isVisitor,
  isOverview,
  majorIds,
  galilean,
  missions,
  smallBodies,
  overviews,
  classification,
  isJovian,
  type Target,
  type Overview,
} from '../engine/destinations'
import { byId as $, esc, icon } from './layout'
import { label, nice } from './readouts'
import { fields } from './stars'
import type { Observatory } from '../render/scene'

export const sections = [
  { name: 'Планеты', ids: ['sun', ...majorIds] },
  { name: 'Спутники', ids: ['moon', ...galilean, 25544] },
  { name: 'Малые тела', ids: [...smallBodies, 'minor'] },
  { name: 'Аппараты', ids: missions },
] satisfies { name: string; ids: Target[] }[]
export function emblem(id: Target) {
  if (isDeep(id) || isMap(id)) return Telescope
  if (isStar(id)) return Star
  if (typeof id === 'number') return Satellite
  if (isVisitor(id))
    return visitors[id].type === 'mission'
      ? Rocket
      : visitors[id].type === 'comet'
        ? Telescope
        : Mountain
  if (isOverview(id)) return Orbit
  if (id === 'sun') return Sun
  if (id === 'moon' || (isPlanet(id) && planets[id].parent === 'jupiter')) return Moon
  return Globe
}
export function mini(id: Target) {
  if (isPlanet(id) || id === 'sun' || id === 'moon' || id === 'earth') {
    const url = isPlanet(id) ? 'planets/thumb/' + id : 'maps/' + (id === 'earth' ? 'day' : id)
    return (
      '<i class="disk ' +
      id +
      '" style="background-image:url(' +
      import.meta.env.BASE_URL +
      url +
      '.jpg)"></i>'
    )
  }
  return '<i class="glyph">' + icon(emblem(id), 20) + '</i>'
}
export function openAtlas(view: Observatory, selected: Target, select: (id: Target) => void) {
  const panel = $('content')
  const over = Object.keys(overviews) as Overview[]
  panel.innerHTML = `
    <div class="scope-grid">${over.map((id) => `<button data-visit="${id}" class="${id === selected ? 'current' : ''}">${icon(id === 'reach' ? Rocket : id === 'jovian' ? Eclipse : id === 'inner' ? Sun : Orbit, 22)}<div><b>${id === 'system' ? 'Все планеты' : overviews[id].name}</b><small>${overviews[id].hint}</small></div>${icon(ChevronRight, 16)}</button>`).join('')}</div>
    <div id="atlas-tabs">${sections.map((s, i) => `<button data-tab="${i}">${s.name}</button>`).join('')}</div>
    <div id="destinations"></div>
    <div id="atlas-note"></div>`
  function tab(i: number) {
    panel
      .querySelectorAll<HTMLElement>('[data-tab]')
      .forEach((el) => el.classList.toggle('chosen', Number(el.dataset.tab) === i))
    $('destinations').innerHTML = sections[i].ids
      .map((id) => {
        const name = label(view, id)
        const caption = isVisitor(id)
          ? visitors[id].source
          : id === 25544
            ? 'NORAD 25544'
            : isPlanet(id)
              ? 'R ≈ ' + nice(planets[id].meanRadius) + ' км'
              : classification(id)
        return `<button data-visit="${id}" class="${id === selected ? 'current' : ''}">${mini(id)}<div><b>${esc(name)}</b><small>${esc(caption)}</small></div></button>`
      })
      .join('')
    $('atlas-note').textContent =
      i > 1
        ? 'JPL Horizons · 2024–2034 · Показаны расчётные траектории и метки объектов.'
        : 'Размеры миниатюр условные. В сцене расстояния и радиусы заданы в километрах.'
  }
  panel
    .querySelectorAll<HTMLElement>('[data-tab]')
    .forEach((b) => (b.onclick = () => tab(Number(b.dataset.tab))))
  panel.onclick = (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-visit]')?.dataset.visit
    if (id) select(id === '25544' ? 25544 : (id as Target))
  }
  tab(
    Math.max(
      0,
      sections.findIndex((s) => (s.ids as Target[]).includes(selected)),
    ),
  )
}
export function jumpBar(view: Observatory, id: Target) {
  const deep = isDeep(id) || isMap(id)
  $('jump').classList.toggle('fields', isStar(id) || deep)
  if (deep) {
    const choices: [Target, string][] = [
      ['dso-m31', 'M 31'],
      ['dso-m42', 'M 42'],
      ['dso-m51', 'M 51'],
      ['dso-m13', 'M 13'],
      ['dso-sgr', 'Sgr A*'],
      ['dso-coma', 'Кома'],
      ['web', '3D-карта'],
    ]
    $('jump').innerHTML = choices
      .map(
        ([key, title]) =>
          `<button data-id="${key}" class="${id === key ? 'selected' : ''}" title="${esc(label(view, key))}">${title}</button>`,
      )
      .join('')
    return
  }
  if (isStar(id)) {
    $('jump').innerHTML = fields
      .map(
        ([target, title]) =>
          `<button data-id="${target}" class="${id === target ? 'selected' : ''}" title="${esc(label(view, target))}">${title}</button>`,
      )
      .join('')
    return
  }
  let targets: Target[]
  if (typeof id === 'number' || id === 'earth' || id === 'moon' || id === 'lunar')
    targets = ['earth', 'moon', 'sun', 25544]
  else if (isJovian(id) && id !== 'jupiter') targets = ['jupiter', ...galilean]
  else if (isVisitor(id)) targets = visitors[id].type === 'mission' ? missions : smallBodies
  else if (id === 'minor') targets = smallBodies
  else if (id === 'reach') targets = missions
  else targets = ['sun', ...majorIds]
  $('jump').innerHTML = targets
    .map((target) => {
      const title = esc(label(view, target))
      const button = target === 25544 ? icon(Satellite, 19) + 'МКС' : mini(target)
      return (
        (target === 25544 ? '<span></span>' : '') +
        `<button data-id="${target}" title="${title}" aria-label="${title}" class="${target === id ? 'selected' : ''}">${button}</button>`
      )
    })
    .join('')
}
