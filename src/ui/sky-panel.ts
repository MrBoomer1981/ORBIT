import './sky-panel.css'
import { ArrowLeft, Bookmark, Box, Crosshair, Image, LocateFixed, Pin, X } from 'lucide'
import { formatDistance, formatNumber, title, type Language } from '../astro/atlas-catalog'
import type { DeepId } from '../astro/deep'
import {
  distanceLy,
  isSpatial,
  skyConstellation,
  skyRegion,
  skyTitle,
  skyType,
} from '../astro/sky-catalog'
import { archive, compactUrl } from '../engine/deep'
import { isDeep } from '../engine/destinations'
import { EarthSky, type SkyObject, type SkySnapshot } from '../render/earth-sky'
import { LY } from '../render/nearby-points'
import type { Observatory } from '../render/scene'
import { text, type Selection } from './atlas-inspector'
import { copy } from './atlas-language'
import { tip } from './atlas-layout'
import { byId as $, icon } from './layout'
import { SkyGuides } from './sky-guides'
import { drawLocator } from './sky-locator'

const words = {
  ru: {
    sky: 'Небо с Земли',
    image: 'Снимок',
    back: 'К снимку',
    where: 'Где это?',
    map: 'К карте',
    space: 'Показать в 3D',
    field: 'Поле зрения',
    closer: 'Ближе',
    wide: 'Созвездие',
    center: 'В центр',
    galactic: 'Центр',
    unknown: 'В каталоге нет расстояния',
    separate: 'Отдельное изображение',
    scale: 'Увеличение',
    failed: 'Снимок недоступен',
    point: 'Известно направление на объект. Границы снимка на небе не определены.',
    outline: 'Пунктир показывает границы снимка.',
    guide: 'Всё небо · плоскость Млечного Пути',
    from: 'от Земли',
  },
  en: {
    sky: 'Sky from Earth',
    image: 'Image',
    back: 'Back to image',
    where: 'Where is it?',
    map: 'Back to map',
    space: 'Show in 3D',
    field: 'Field of view',
    closer: 'Closer',
    wide: 'Constellation',
    center: 'Center',
    galactic: 'Center',
    unknown: 'No catalog distance',
    separate: 'Standalone image',
    scale: 'Magnification',
    failed: 'Image unavailable',
    point: 'The sky position is known. The image has no registered sky footprint.',
    outline: 'The dashed line traces the image.',
    guide: 'All sky · Milky Way plane',
    from: 'from Earth',
  },
}
const archiveTitles: Partial<Record<DeepId, string>> = {
  'dso-sgr': 'EHT radio reconstruction · 2022',
  'dso-m87star': 'EHT radio reconstruction · 2019',
  'dso-crab': 'Pulsar environment · 2018',
  'dso-vela': 'Chandra X-ray image · 2013',
}
const button = (id: string, glyph: Parameters<typeof icon>[0]) =>
  `<button id="sky-${id}">${icon(glyph, 16)}<span></span></button>`
const label = (id: string, value: string) => ($('sky-' + id).lastElementChild!.textContent = value)

function angle(fov: number, lang: Language) {
  return fov < 1 ? formatNumber(fov * 60, 2, lang) + '′' : formatNumber(fov, 2, lang) + '°'
}

type ArchiveFrame = { scale: number; x: number; y: number }
export type SkyStep = { sky: SkySnapshot; frame: ArchiveFrame }
const fullImage = { scale: 1, x: 0, y: 0 }

export class SkyPanel {
  readonly chart: EarthSky
  private guides: SkyGuides
  private image: HTMLImageElement
  private frame = fullImage
  private archiveFailed = false
  private language: Language = 'ru'
  private guideCanvas = $('sky-guides') as HTMLCanvasElement

  constructor(private view: Observatory) {
    this.chart = new EarthSky(view)
    this.guides = new SkyGuides(this.guideCanvas, view)
    this.guideCanvas.insertAdjacentHTML(
      'beforebegin',
      '<div id="sky-archive" hidden><img alt="" draggable="false"></div>',
    )
    this.image = $('sky-archive').querySelector('img')!
    this.image.onerror = () => {
      this.archiveFailed = true
    }
    $('pilot-side').insertAdjacentHTML(
      'afterbegin',
      `
      <section id="sky-card" class="pane" aria-labelledby="sky-title" hidden>
        <div class="summary-head"><span class="eyebrow" id="sky-type"></span>
          <button id="sky-save">${icon(Bookmark, 16)}</button><button id="sky-pin">${icon(Pin, 16)}</button><button id="sky-fold">${icon(X, 18)}</button>
        </div>
        <div data-scroll>
          <h1 id="sky-title"></h1>
          <div id="sky-id"></div>
          <div id="sky-facts"><span id="sky-distance"></span><span id="sky-region"></span></div>
          <figure id="sky-atlas" hidden><canvas id="sky-locator"></canvas><figcaption id="sky-legend"></figcaption></figure>
          <p id="sky-note"></p>
        </div>
        <div id="sky-actions">${button('photo', Image)}${button('where', LocateFixed)}${button('space', Box)}</div>
      </section>`,
    )
    $('pilot-zoom').insertAdjacentHTML(
      'afterend',
      `
      <div id="sky-footer" hidden>
        <div id="sky-readout"><div class="eyebrow" id="sky-mode"></div><div id="sky-fov"></div></div>
        <nav class="pane" id="sky-tools">${button('exit', ArrowLeft)}<button id="sky-wide"></button><button id="sky-closer"></button>${button('center', Crosshair)}</nav>
        <div id="sky-credit"></div>
      </div>`,
    )
    $('sky-wide').onclick = () => this.chart.where(42)
    $('sky-closer').onclick = () => this.chart.where(6)
    $('sky-center').onclick = () => {
      if (this.standalone) this.frame = fullImage
      else this.chart.center()
    }
    const resize = () => {
      this.chart.offsetX = Math.min(154, Math.max(108, innerWidth * 0.115))
      $('sky-archive').style.setProperty('--shift', this.chart.offsetX + 'px')
    }
    resize()
    window.addEventListener('resize', resize)
  }

  get active() {
    return this.chart.active
  }
  private get standalone() {
    const id = this.chart.object?.id
    return this.chart.mode === 'photo' && isDeep(id) && archive[id]
  }
  snapshot(): SkyStep | undefined {
    const sky = this.chart.snapshot()
    return sky && { sky, frame: this.frame }
  }
  restore(step?: SkyStep) {
    if (step) {
      this.frame = step.frame
      this.chart.restore(step.sky)
    } else this.chart.close()
  }
  open(o: SkyObject, photo: boolean) {
    this.frame = fullImage
    this.chart.open(
      o,
      photo && isDeep(o.id) && (this.view.deep.fields.has(o.id) || archive[o.id]) ? 'photo' : 'context',
    )
  }
  zoom(amount: number) {
    if (!this.standalone) return this.chart.zoom(amount)
    this.frame = { ...this.frame, scale: Math.max(1, Math.min(8, this.frame.scale * Math.exp(-amount))) }
    this.spin(0, 0)
  }
  spin(dx: number, dy: number) {
    if (!this.standalone) return this.chart.spin(dx, dy)
    const { scale, x, y } = this.frame
    const extent = Math.min(2, (scale - 1) * 0.4)
    const limit = (v: number) => Math.max(-extent, Math.min(extent, v))
    this.frame = { scale, x: limit(x + dx / innerHeight), y: limit(y + dy / innerHeight) }
  }
  mark(saved: boolean, pinned: boolean) {
    const t = copy[this.language]
    tip($('sky-save'), saved ? t.unsave : t.save)
    tip($('sky-pin'), pinned ? t.unpin : t.pin)
    $('sky-save').setAttribute('aria-pressed', String(saved))
    $('sky-pin').setAttribute('aria-pressed', String(pinned))
  }
  show(selection: Selection | undefined, lang: Language) {
    this.language = lang
    const t = words[lang]
    const sky = this.chart
    const id = selection?.id
    const o = sky.object ?? (isDeep(id) ? this.view.deep.lookup.get(id) : undefined)
    const context = sky.active && sky.mode === 'context'
    const photo = sky.active && !context
    $('pilot').classList.toggle('on-sky', sky.active)
    $('pilot-sky').setAttribute('aria-pressed', String(sky.active))
    tip($('pilot-sky'), sky.active ? t.map + ' · Esc' : copy[lang].skyTip)
    $('sky-footer').hidden = !sky.active
    this.guideCanvas.hidden = !context
    $('sky-archive').hidden = !this.standalone
    $('sky-card').hidden = !o || !selection?.open
    if (!o) return
    const star = 'distance' in o
    const field = star ? undefined : this.view.deep.fields.get(o.id)
    const item = star ? undefined : archive[o.id]
    const name = star ? title(o.id, lang) : skyTitle(o, lang)
    const ly = star ? o.distance / LY : distanceLy(o.id)
    const spatial = star || isSpatial(o)
    $('pilot-reopen').hidden = !!selection?.open
    $('sky-card').dataset.target = o.id
    $('pilot-reopen').firstElementChild!.textContent = name
    text('sky-title', name)
    text('sky-type', star ? copy[lang].star : skyType(o, lang))
    const code = star || name === o.designation ? '' : o.designation + ' · '
    text('sky-id', code + t.wide + ' · ' + skyConstellation(o.constellation, lang))
    text('sky-region', star ? copy[lang].galaxy + ' · J2016.0' : skyRegion(o, lang))
    text('sky-distance', ly ? '≈ ' + formatDistance(ly * LY, lang) + ' ' + t.from : t.unknown)
    const note = sky.active && item ? t.point : context && field ? t.outline : ''
    text('sky-note', note)
    $('sky-note').hidden = !note
    $('sky-pin').hidden = !spatial
    tip($('sky-fold'), copy[lang].collapse)
    $('sky-atlas').hidden = !context
    text('sky-legend', t.guide)
    $('sky-space').hidden = !spatial
    $('sky-photo').hidden = photo || (!field && !item)
    $('sky-where').hidden = context
    label('where', t.where)
    label('space', t.space)
    label('photo', context ? t.back : t.image)
    if (!sky.active) return
    text('sky-wide', t.wide + ' · 42°')
    text('sky-closer', t.closer + ' · 6°')
    $('sky-wide').hidden = $('sky-closer').hidden = !context
    label('exit', t.map)
    label('center', t.center)
    if (this.standalone) {
      const file = compactUrl(this.standalone.file)
      if (this.image.getAttribute('src') !== file) {
        this.archiveFailed = false
        this.image.src = file
      }
      this.image.alt = name
    }
    const source = star
      ? undefined
      : field
        ? field.survey
        : item
          ? lang === 'ru'
            ? item.caption
            : archiveTitles[o.id]
          : undefined
    text('sky-mode', this.standalone ? t.separate : t.sky)
    text(
      'sky-credit',
      source && (field || photo)
        ? source + ' · ' + (field?.credit ?? item!.credit)
        : 'OpenNGC · HYG · Gaia DR3',
    )
  }
  render(dt: number) {
    const sky = this.chart
    const lang = this.language
    const t = words[lang]
    if (this.standalone) {
      const { scale, x, y } = this.frame
      this.image.style.transform = `translate(${x * innerHeight}px,${y * innerHeight}px) scale(${scale})`
      text(
        'sky-fov',
        this.archiveFailed ? t.failed : t.scale + ' · ' + formatNumber(scale, 2, lang) + '×',
      )
      return
    }
    sky.render(dt)
    if (this.view.hidden) return
    const error = this.view.deep.state === 'error'
    text('sky-fov', t.field + ' · ' + angle(sky.fov, lang) + (error ? ' · ' + t.failed : ''))
    if (sky.mode !== 'context') return
    const card = $('sky-card')
    const left = $('pilot-side').getBoundingClientRect().right
    this.guides.draw(sky, lang, this.view.layer.labels, left)
    if (left && !card.hidden)
      drawLocator($('sky-locator') as HTMLCanvasElement, this.view, sky.object!, sky.camera, t.galactic)
  }
}
