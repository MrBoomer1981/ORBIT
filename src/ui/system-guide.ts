import './system-guide.css'
import { ArrowUpRight, ChevronRight } from 'lucide'
import { formatNumber, title, type Language } from '../astro/atlas-catalog'
import {
  checkedOn,
  hosts,
  proxima,
  type Exoplanet,
  type Host,
  type Measurement,
  type Source,
} from '../astro/exoplanets'
import {
  systemMedia,
  mediaLicenseUrl,
  type SystemMediaKey,
  type SystemMedia,
} from '../astro/system-media'
import { systemStories } from '../astro/system-stories'
import { alpha, companion, storyKeys, systemHost } from '../astro/systems'
import type { Anchor } from '../render/spatial'
import { copy } from './atlas-language'
import { byId as $, esc, icon } from './layout'
import { systemCopy } from './system-language'

export type Section = 'summary' | 'story' | 'compare' | 'details'
export type Rows = [string, string][]

function sourceLink({ title, url }: Source) {
  return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(url)}">${esc(title)}${icon(ArrowUpRight, 13)}</a>`
}
function references(items: Source[], lang: Language) {
  const sources = new Map(items.map((item) => [item.url, item]))
  return '<h3>' + systemCopy[lang].sources + '</h3>' + [...sources.values()].map(sourceLink).join('')
}
function checked(lang: Language) {
  const date = new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(checkedOn))
  return systemCopy[lang].checked + ' ' + date
}

function measurements(host: Host, p: Exoplanet | undefined, lang: Language): Rows {
  const t = systemCopy[lang]
  const number = (n: number) => formatNumber(n, 8, lang)
  const value = (m?: Measurement, unit = '') => {
    if (!m) return t.unknown
    const { value, plus, minus } = m
    const error =
      plus === undefined || minus === undefined
        ? ''
        : plus === minus
          ? ' ± ' + number(plus)
          : ' +' + number(plus) + ' / −' + number(minus)
    return number(value) + error + (unit ? ' ' + unit : '')
  }
  if (p)
    return [
      [t.method, t[p.method]],
      [t.year, String(p.year)],
      [t.period, value(p.period, t.days)],
      [t.axis, value(p.axis, t.au)],
      [p.minimumMass ? t.minimum : t.mass, value(p.mass)],
      [copy[lang].radius, value(p.radius)],
    ]
  return [
    [t.aroundStar, String(host.planets.length)],
    [copy[lang].radius, value(host.radius)],
    [t.mass, value(host.mass)],
    [t.temperature, value(host.temperature, 'K')],
    [t.luminosity, value(host.luminosity)],
  ]
}

function comparisons(host: Host, p: Exoplanet | undefined, lang: Language) {
  const t = systemCopy[lang]
  const r = p ? p.radius : host.radius
  const metrics: [string, number][] = p
    ? [
        [p.minimumMass ? t.minimum : t.mass, p.mass.value],
        [t.period, p.period.value / 365.25636],
      ]
    : [
        [t.temperature, host.temperature.value / 5772],
        [t.luminosity, host.luminosity.value],
      ]
  if (p && !r) metrics.push([t.axis, p.axis.value])
  const pct = (ratio: number) =>
    formatNumber(Number((ratio * 100).toPrecision(4)), ratio >= 0.1 ? 1 : 4, lang) +
    (lang === 'ru' ? ' %' : '%')
  const scale = 92 / Math.max(1, ...metrics.map(([, ratio]) => ratio))
  const heading = p ? t.versusEarth : t.versusSun
  const disks = r
    ? `<div class="size-row">
    <div class="disks" aria-hidden="true">
      <i style="width:${100 / Math.max(1, r.value)}%"></i>
      <b style="width:${100 * Math.min(1, r.value)}%"></b>
    </div>
    <div>${copy[lang].radius}<strong>${pct(r.value)}</strong><small>${t.shared}</small></div>
    </div>`
    : ''
  const bars = metrics
    .map(
      ([label, ratio], i) => `<div class="metric" style="--delay:${i * 80}ms">
    <div>${label}<strong>${pct(ratio)}</strong></div>
    <div class="metric-track" aria-hidden="true"><i style="width:${ratio * scale}%"></i><b style="left:${scale}%"></b></div></div>`,
    )
    .join('')
  return `<div class="comparison"><h3>${heading}</h3>${disks}${bars}<small>${t.reference}</small>${p?.minimumMass ? '<p>' + t.minimumNote + '</p>' : ''}</div>`
}

export function planetLinks(host: Host, id: Anchor, lang: Language) {
  return (
    '<div class="planet-links">' +
    host.planets
      .map(
        (p) =>
          `<button data-id="${p.id}" title="${title(p.id, lang)}" aria-label="${title(p.id, lang)}" aria-current="${id === p.id}">${p.letter}</button>`,
      )
      .join('') +
    '</div>'
  )
}

function family(host: Host, id: Anchor, lang: Language) {
  const t = systemCopy[lang]
  if (host.id !== id) {
    return (
      `<button class="host-link" data-id="${host.id}">${title(host.id, lang)}${icon(ChevronRight, 15)}</button>` +
      planetLinks(host, id, lang)
    )
  }
  const multiple = host.system === 'alpha'
  const stars = multiple
    ? `<div class="components"><span>${t.components}</span>${alpha
        .map(
          (key, i) =>
            `<button data-id="${key}" aria-label="${title(key, lang)}" title="${title(key, lang)}" aria-current="${id === key}">${['A', 'B', 'C'][i]}</button>`,
        )
        .join('')}</div>`
    : ''
  const primary = multiple ? hosts[proxima]! : host
  const caption = t.confirmed + ' · ' + primary.planets.length
  const links = planetLinks(primary, id, lang)
  return (
    stars +
    `<div class="planet-count">${caption}</div>` +
    (multiple ? `<div class="components"><span>${t.ofProxima}</span>${links}</div>` : links) +
    `<small>${checked(lang)}</small>`
  )
}

export const compactGuide = matchMedia('(max-width: 1120px)')
export class SystemGuide {
  readonly viewer = $('pilot-viewer') as HTMLDialogElement
  private media?: SystemMedia
  private lang: Language = 'ru'

  constructor() {
    $('pilot-image').onclick = () => {
      if (!this.media) return
      this.showMedia()
      this.viewer.showModal()
    }
    $('viewer-close').onclick = () => this.viewer.close()
    $('viewer-language').onclick = () => $('pilot-language').click()
    this.viewer.onclose = () => $('viewer-image').removeAttribute('src')
    for (const panel of [$('pilot-body'), this.viewer]) {
      panel.addEventListener('click', (e) => {
        const link = (e.target as Element).closest('a')
        if (!link || !window.orbit) return
        e.preventDefault()
        void window.orbit.citation(link.href).catch(() => {
          link.textContent = systemCopy[this.lang].sourceError + ' ' + link.href
        })
      })
    }
  }

  private showMedia() {
    const m = this.media!
    const l = this.lang
    const picture = $('viewer-image') as HTMLImageElement
    picture.src = m.src
    picture.alt = m.title[l]
    $('viewer-type').textContent = systemCopy[l][m.kind]
    $('viewer-title').textContent = m.title[l]
    $('viewer-caption').textContent = m.caption[l]
    $('viewer-language').textContent = l === 'ru' ? 'EN' : 'RU'
    $('viewer-credit').innerHTML =
      sourceLink({ title: m.credit, url: m.url }) +
      sourceLink({ title: 'CC BY 4.0', url: mediaLicenseUrl })
  }

  show(id: Anchor | undefined, section: Section, lang: Language, rows: Rows) {
    const host = id && systemHost(id)
    const compact = compactGuide.matches
    this.lang = lang
    const guide = $('pilot-guide')
    const data = $('pilot-sources')
    const charts = $('pilot-comparisons')
    const tabs = $('pilot-tabs')
    const details = $('pilot-details')
    const image = $('pilot-image')
    $('pilot-action').classList.toggle('rich', !!host)
    tabs.hidden = !host
    data.hidden = guide.hidden = image.hidden = true
    charts.hidden = !host || compact
    if (!host || !id) {
      if (details.parentElement !== $('pilot-actions')) $('pilot-actions').append(details)
      details.removeAttribute('aria-pressed')
      charts.removeAttribute('data-key')
      return
    }
    const p = companion(id)
    const t = systemCopy[lang]
    const key = p?.id ?? storyKeys.get(host.id)!
    const story = systemStories[key]
    this.media =
      systemMedia[key as SystemMediaKey] ?? systemMedia[storyKeys.get(host.id)! as SystemMediaKey]
    image.hidden = !this.media
    image.lastElementChild!.textContent =
      this.media.kind === 'photo' ? (p ? t.hostPhoto : t.photo) : t.artwork
    image.title = this.media.title[lang] + ' · ' + t[this.media.kind]
    if (this.viewer.open) this.showMedia()
    if (details.parentElement !== tabs) tabs.insertBefore(details, $('pilot-compare'))
    $('pilot-summary').textContent = copy[lang].summary
    $('pilot-story').textContent = t.story
    $('pilot-compare').textContent = t.compare
    $('pilot-compare').hidden = !compact
    for (const el of tabs.querySelectorAll('button'))
      el.setAttribute('aria-pressed', String('pilot-' + section === el.id))
    if (!compact && charts.dataset.key !== key + lang) {
      charts.dataset.key = key + lang
      charts.innerHTML = comparisons(host, p, lang)
    }
    if (section === 'details') {
      rows.unshift(...measurements(host, p, lang))
      data.hidden = false
      data.innerHTML =
        `<p>${p ? t.unitEarth : t.unitSun} ${p?.minimumMass ? t.minimumNote : ''}</p>
        <p>${host.planets.length ? t.guide : ''} ${t.modelNote}</p>
        <small>${checked(lang)}</small>` +
        references([...host.sources, ...(p?.sources ?? []), ...story.sources], lang)
    } else {
      guide.hidden = false
      const intro = '<p>' + esc(story[lang].intro) + '</p>'
      if (section === 'compare' && compact) guide.innerHTML = comparisons(host, p, lang)
      else if (section === 'story')
        guide.innerHTML =
          intro +
          story[lang].paragraphs.map((s) => '<p>' + esc(s) + '</p>').join('') +
          references(story.sources, lang)
      else guide.innerHTML = intro + family(host, id, lang)
    }
  }
}
