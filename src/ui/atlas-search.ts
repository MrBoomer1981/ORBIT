import { Bookmark, ChevronRight, Image } from 'lucide'
import { formatDistance, searchIndex, title, type Language } from '../astro/atlas-catalog'
import { barnard, proxima } from '../astro/star-names'
import { trappist } from '../astro/exoplanets'
import { companion } from '../astro/systems'
import { archive, type DeepCatalog } from '../engine/deep'
import { searchSky, skyTitle, skyConstellation } from '../astro/sky-catalog'
import type { DeepId } from '../astro/deep'
import { isDeep, isStar, type StarId } from '../engine/destinations'
import { solar, type Anchor, type SpatialAtlas } from '../render/spatial'
import { copy } from './atlas-language'
import { byId as $, icon } from './layout'

type Filter = 'all' | 'objects' | 'saved'
const highlights: StarId[] = [proxima, 'hyg-71456', 'hyg-71453', trappist, barnard, 'hyg-32263']
const featured: DeepId[] = ['dso-m42', 'dso-m31', 'dso-m45', 'dso-sgr', 'dso-m87star']

export class AtlasSearch {
  private input = $('pilot-query') as HTMLInputElement
  private results = $('pilot-results')
  private find
  private filter: Filter = 'all'
  private sky: DeepId[]
  private lang: Language = 'ru'
  private page = 30
  private onSky = false
  constructor(
    private atlas: SpatialAtlas,
    private catalog: DeepCatalog,
    private saved: Set<unknown>,
    choose: (id: Anchor) => void,
  ) {
    this.find = searchIndex([...solar, ...atlas.nearby.keys(), ...atlas.systems.planets.keys()])
    this.sky = [
      ...new Set([
        ...featured,
        ...catalog.fields.keys(),
        ...atlas.markers.keys(),
        ...catalog.lookup.keys(),
      ]),
    ].filter((id) => catalog.lookup.has(id))
    this.input.oninput = () => this.reset(this.filter)
    for (const filter of ['all', 'objects', 'saved'] as const)
      $('pilot-' + filter).onclick = () => this.reset(filter)
    this.results.onclick = (e) => {
      const row = (e.target as Element).closest('button')
      if (!row) return
      if (row.dataset.id) choose(row.dataset.id as Anchor)
      else {
        const firstNew = this.page
        this.page += 30
        this.render(this.lang)
        this.results.querySelectorAll('button')[firstNew]?.focus()
      }
    }
    $('pilot-finder').onkeydown = (e) => {
      if (e.isComposing) return
      const rows = [...this.results.querySelectorAll('button')]
      const idx = rows.indexOf(document.activeElement as HTMLButtonElement)
      if (e.key === 'Enter' && e.target === this.input) {
        e.preventDefault()
        rows[0]?.click()
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const next = idx + (e.key === 'ArrowDown' ? 1 : -1)
        if (next < 0) this.input.focus()
        else rows[next]?.focus()
      }
    }
  }
  open(lang: Language, sky = false) {
    this.lang = lang
    this.input.value = ''
    this.onSky = sky
    this.reset('all')
  }
  private reset(filter: Filter) {
    this.page = 30
    this.filter = filter
    this.render(this.lang)
    this.results.scrollTop = 0
    this.input.focus()
  }
  render(lang: Language) {
    this.lang = lang
    for (const filter of ['all', 'objects', 'saved'] as const)
      $('pilot-' + filter).setAttribute('aria-pressed', String(this.filter === filter))
    const t = copy[lang]
    const q = this.input.value.trim()
    const saved = this.filter === 'saved'
    const bodies = this.filter === 'objects' ? [] : this.find(q, lang)
    const sky = q
      ? searchSky(this.catalog.objects, q, saved ? this.catalog.objects.length : this.page + 1).map(
          (o) => o.id,
        )
      : this.sky
    let ids: Anchor[]
    if (this.filter === 'objects') ids = sky
    else if (saved) ids = [...bodies, ...sky].filter((id) => this.saved.has(id))
    else if (q) ids = [...bodies, ...sky]
    else if (this.onSky) ids = [...sky, ...bodies]
    else {
      const first: Anchor[] = [
        ...highlights.filter((id) => this.atlas.nearby.has(id)),
        ...featured.filter((id) => this.catalog.lookup.has(id)),
        ...solar,
      ]
      ids = [...new Set([...first, ...bodies, ...sky])]
    }
    const empty = saved && !q ? t.noSaved : t.empty
    this.results.innerHTML =
      ids
        .slice(0, this.page)
        .map((id) => {
          if (isDeep(id)) {
            const o = this.catalog.lookup.get(id)!
            const name = skyTitle(o, lang)
            const detail = name === o.designation ? skyConstellation(o, lang) : o.designation
            const photo = archive[id] || this.catalog.fields.has(id)
            return `<button data-id="${id}"><span>${name}</span>${photo ? icon(Image, 14) : ''}${this.saved.has(id) ? icon(Bookmark, 13) : ''}<small>${detail}</small></button>`
          }
          const detail = isStar(id)
            ? formatDistance(this.atlas.nearby.get(id)!.local.length(), lang)
            : companion(id)
              ? t.exoplanet
              : t.solar
          return `<button data-id="${id}"><span>${title(id, lang)}</span>${this.saved.has(id) ? icon(Bookmark, 13) : ''}<small>${detail}</small></button>`
        })
        .join('') || '<p>' + empty + '</p>'
    if (ids.length > this.page)
      this.results.insertAdjacentHTML(
        'beforeend',
        '<button>' + t.more + icon(ChevronRight, 15) + '</button>',
      )
  }
}
