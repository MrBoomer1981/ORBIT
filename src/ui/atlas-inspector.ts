import { Circle, CircleDot } from 'lucide'
import { formatDistance, formatNumber, title, type Language } from '../astro/atlas-catalog'
import { alpha, companion, systemHost } from '../astro/systems'
import { neighborhoodRadiusPc } from '../astro/neighborhood'
import { AU, galilean, isDeep, isJovian, isStar } from '../engine/destinations'
import { PC } from '../render/nearby-points'
import type { Observatory } from '../render/scene'
import { radius, type Anchor, type Body, type SpatialAtlas } from '../render/spatial'
import { copy } from './atlas-language'
import { tip } from './atlas-layout'
import { byId as $, icon } from './layout'
import { planetLinks, SystemGuide, type Section } from './system-guide'
import { systemCopy } from './system-language'

const jovian: Body[] = ['jupiter', ...galilean]
export function inAlpha(id: Anchor) {
  return systemHost(id)?.system === 'alpha'
}

export interface Selection {
  id: Anchor
  open: boolean
  section: Section
  scroll: number
  paragraph?: { index: number; fraction: number }
}

export function text(id: string, value: string) {
  const el = $(id)
  if (el.textContent !== value) el.textContent = value
}

export class AtlasInspector {
  readonly guide = new SystemGuide()
  private lastFamily = ''
  constructor(
    private view: Observatory,
    private atlas: SpatialAtlas,
    choose: (id: Anchor) => void,
  ) {
    $('pilot-guide').onclick = $('pilot-members').onclick = (e) => {
      const id = (e.target as Element).closest('button')?.dataset.id as Anchor | undefined
      if (id) choose(id)
    }
  }

  family(lang: Language, visible: boolean) {
    const id = this.atlas.destination
    const host = systemHost(id)
    const show = visible && (!!host || isJovian(id))
    $('pilot-family').hidden = !show
    if (!show || this.lastFamily === lang + id) return
    this.lastFamily = lang + id
    const stars = inAlpha(id)
    $('pilot-overview').firstElementChild!.textContent = stars
      ? copy[lang].alpha
      : host
        ? title(host.id, lang)
        : copy[lang].jovian
    $('pilot-members').innerHTML =
      (stars ? alpha : host ? [host.id] : jovian)
        .filter((key) => !isStar(key) || this.atlas.nearby.has(key))
        .map(
          (key) =>
            `<button data-id="${key}" aria-current="${key === id}">${icon(key === id ? CircleDot : Circle, 14)}${title(key, lang)}</button>`,
        )
        .join('') + (host?.planets.length ? planetLinks(host, id, lang) : '')
  }

  mark(t: typeof copy.ru, saved: boolean, pinned: boolean) {
    tip($('pilot-save'), saved ? t.unsave : t.save)
    tip($('pilot-pin'), pinned ? t.unpin : t.pin)
    $('pilot-save').setAttribute('aria-pressed', String(saved))
    $('pilot-pin').setAttribute('aria-pressed', String(pinned))
  }

  action(id: Body) {
    const host = systemHost(id)
    if (
      !host ||
      this.atlas.anchor !== id ||
      this.atlas.automatic ||
      this.view.flight.distance > this.atlas.framing(id) * 1.01
    )
      return 'explore'
    if (companion(id)) return 'return'
    return this.view.flight.distance <= radius(id) * 5.01 ? 'overview' : 'closer'
  }

  show(selection: Selection | undefined, lang: Language) {
    const deep = isDeep(selection?.id)
    $('pilot-action').hidden = deep || !selection?.open
    $('pilot-reopen').hidden = !selection || selection.open
    this.atlas.systems.selected = selection?.id
    if (!selection?.open || isDeep(selection.id)) {
      this.guide.show(undefined, 'summary', lang, [])
      if (selection && !isDeep(selection.id))
        $('pilot-reopen').firstElementChild!.textContent = title(selection.id, lang)
      return
    }
    const { id, section, scroll } = selection
    const details = section === 'details'
    const name = title(id, lang)
    const t = copy[lang]
    const star = isStar(id) ? this.atlas.nearby.get(id) : undefined
    const satellite = isJovian(id) && id !== 'jupiter'
    const kind =
      star || id === 'sun' ? t.star : id === 'moon' ? t.moon : satellite ? t.satellite : t.planet
    const host = systemHost(id)
    const p = companion(id)
    const words = systemCopy[lang]
    text('pilot-name', name)
    text('pilot-type', p ? t.exoplanet : host ? t.star + ' · ' + host.spectral : kind)
    const group = p
      ? words.period + ' · ' + formatNumber(p.period.value, 3, lang) + ' ' + words.days
      : inAlpha(id) && isStar(id)
        ? t.alpha + ' · ' + ['A', 'B', 'C'][alpha.indexOf(id)]
        : star
          ? t.nearby
          : satellite
            ? t.jovian
            : t.solar
    text(
      'pilot-group',
      host && star
        ? (inAlpha(id) ? group + ' · ' : t.fromSun + ' · ') + formatDistance(star.local.length(), lang)
        : group,
    )
    const action = this.action(id)
    $('pilot-explore').firstElementChild!.textContent = action === 'explore' ? t.explore : words[action]
    $('pilot-action').dataset.target = id
    $('pilot-action').classList.toggle('catalog-id', name.startsWith('Gaia DR3'))
    const rows: [string, string][] = []
    if (star) {
      rows.push([t.epoch, 'J2016.0'])
      const gaia = id.startsWith('gaia')
      const catalog = (gaia ? 'Gaia DR3 ' : 'HYG ') + id.slice(id.indexOf('-') + 1)
      if (name !== catalog) rows.push([gaia ? 'Gaia DR3' : 'HYG', id.slice(id.indexOf('-') + 1)])
      rows.push([t.magnitude + ' ' + (gaia ? 'G' : 'V'), formatNumber(star.magnitude, 2, lang)])
    } else if (id !== 'sun' && !p) rows.push([t.radius, formatDistance(radius(id), lang)])
    this.guide.show(id, section, lang, rows)
    $('pilot-data').innerHTML =
      rows.map(([key, value]) => '<dt>' + key + '</dt><dd>' + value + '</dd>').join('') +
      '<dt>' +
      (p ? words.cameraStar : t.fromCamera) +
      '</dt><dd id="pilot-camera"></dd>'
    $('pilot-details').setAttribute('aria-expanded', String(details))
    $('pilot-data').hidden = !details
    this.readout(id, lang)
    const body = $('pilot-body')
    body.scrollTop = scroll
    if (section === 'story' && selection.paragraph) {
      const { index, fraction } = selection.paragraph
      const item = body.querySelectorAll('#pilot-guide p')[index]
      if (item) {
        const box = item.getBoundingClientRect()
        body.scrollTop += box.top - body.getBoundingClientRect().top + box.height * fraction
      }
    }
  }

  readout(id: Body, lang: Language) {
    const t = copy[lang]
    const distance = (km: number) => formatDistance(km, lang)
    const planet = companion(id)
    const target = this.atlas.position(planet?.host ?? id)
    if (!$('pilot-data').hidden) text('pilot-camera', distance(this.view.flight.eye.distanceTo(target)))
    const chart = $('pilot-chart')
    const rich = !!systemHost(id)
    $('pilot-stat').hidden = rich
    chart.hidden = rich || id === 'sun'
    if (rich) return
    if (id === 'sun') {
      text('pilot-stat', t.radius + ' · ' + distance(radius(id)))
      return
    }
    const moon = id === 'moon'
    const jovianMoon = isJovian(id) && id !== 'jupiter'
    const parent = moon ? 'earth' : jovianMoon ? 'jupiter' : 'sun'
    const value = target.distanceTo(this.atlas.position(parent))
    const label = (moon ? t.fromEarth : jovianMoon ? t.fromJupiter : t.fromSun) + ' · ' + distance(value)
    const limit = isStar(id) ? neighborhoodRadiusPc * PC : moon ? 500000 : jovianMoon ? 2e6 : 32 * AU
    const max = distance(limit)
    text('pilot-max', max)
    text('pilot-stat', label)
    const description = label + ' (0 – ' + max + ')'
    if (chart.getAttribute('aria-label') !== description) chart.setAttribute('aria-label', description)
    chart.style.setProperty('--extent', Math.min(100, (100 * value) / limit).toFixed(3) + '%')
  }
}
