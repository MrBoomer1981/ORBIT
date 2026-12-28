import { Constellation } from 'astronomy-engine'
import { Pause, Play } from 'lucide'
import { formatDistance, formatNumber, title } from '../astro/atlas-catalog'
import type { DeepId } from '../astro/deep'
import { angles } from '../render/coordinates'
import type { SkyObject } from '../render/earth-sky'
import { skyTitle } from '../astro/sky-catalog'
import { proxima } from '../astro/star-names'
import { companion, isCompanion, systemHost } from '../astro/systems'
import { AU, isDeep, isJovian, isStar } from '../engine/destinations'
import { LY, PC } from '../render/nearby-points'
import type { Observatory } from '../render/scene'
import {
  galaxyRange,
  radius,
  solar,
  type Anchor,
  type SpatialAtlas,
  type SpatialSnapshot,
} from '../render/spatial'
import { AtlasInspector, inAlpha, text, type Selection } from './atlas-inspector'
import { AtlasLabels } from './atlas-labels'
import { copy, language } from './atlas-language'
import { localize, mountAtlas, tip } from './atlas-layout'
import { AtlasSearch } from './atlas-search'
import { byId as $, icon } from './layout'
import { compactGuide, type Section } from './system-guide'
import { SkyPanel, type SkyStep } from './sky-panel'
import { systemCopy } from './system-language'

const panels = { search: 'finder', layers: 'map', menu: 'settings' }
type Panel = keyof typeof panels
type Step = { camera: SpatialSnapshot; selection?: Selection; sky?: SkyStep }
const emptyPins = new Set<Anchor>()

function stored(key: string): unknown[] | undefined {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(list)) return list
  } catch {
    /* Leave unreadable legacy data untouched. */
  }
  return undefined
}

export class PilotUI {
  private root = mountAtlas()
  private lang = language()
  private labels: AtlasLabels
  private inspector: AtlasInspector
  readonly sky: SkyPanel
  private search: AtlasSearch
  private saved = new Set([...(stored('saved') ?? []), ...(stored('atlas.planets') ?? [])])
  private pins: Set<Anchor>
  private landmarks = true
  private sun = false
  private selection?: Selection
  private history: Step[] = []
  private panel?: Panel
  private quiet = false
  private zoomStarted = -Infinity
  private alertTimer = 0
  private obstacles: DOMRect[] = []
  private dirty = true

  constructor(
    private view: Observatory,
    private atlas: SpatialAtlas,
    classic: () => void,
  ) {
    const select = (id: Anchor) => this.select(id)
    this.labels = new AtlasLabels(view, atlas, $('pilot-labels'), (id) => {
      if (id === 'sun' && atlas.grouped) this.go('earth', 35 * PC)
      else select(id)
    })
    this.inspector = new AtlasInspector(view, atlas, select)
    this.sky = new SkyPanel(view)
    this.search = new AtlasSearch(atlas, view.deep, this.saved, select)
    $('pilot-sky').onclick = () => {
      if (this.sky.active) this.exitSky()
      else this.openSky(false)
    }
    $('sky-where').onclick = () => this.openSky(false)
    $('sky-photo').onclick = () => this.openSky(true)
    $('sky-space').onclick = () => this.explore()
    $('sky-exit').onclick = () => this.exitSky()
    $('sky-fold').onclick = () => this.fold(false)
    const valid = new Set<unknown>([
      ...solar,
      ...atlas.nearby.keys(),
      ...atlas.systems.planets.keys(),
      ...atlas.markers.keys(),
    ])
    this.pins = new Set(stored('atlas.pins')?.filter((id): id is Anchor => valid.has(id)))
    const help = $('pilot-help') as HTMLDialogElement
    $('pilot-classic').onclick = classic
    $('pilot-info').onclick = () => {
      this.pop()
      help.showModal()
    }
    $('pilot-close').onclick = () => help.close()
    $('pilot-hide').onclick = () => this.toggle()
    $('pilot-language').onclick = () => {
      this.lang = this.lang === 'ru' ? 'en' : 'ru'
      this.persist('atlas.language', this.lang)
      this.translate()
    }
    for (const key of Object.keys(panels) as Panel[]) {
      const btn = $('pilot-' + key)
      btn.setAttribute('aria-controls', 'pilot-' + panels[key])
      btn.setAttribute('aria-expanded', 'false')
      btn.onclick = () => this.pop(this.panel === key ? undefined : key)
    }
    $('pilot-cancel').onclick = () => this.pop()
    $('pilot-sun').onclick = () => {
      this.sun = !this.sun
      this.options()
    }
    $('pilot-labels').setAttribute('role', 'group')
    $('pilot-orbits').onclick = () => {
      view.layer.orbits = !view.layer.orbits
      this.options()
    }
    $('pilot-landmarks').onclick = () => {
      this.landmarks = !this.landmarks
      this.options()
    }
    $('pilot-motion').onclick = () => {
      view.flight.reducedMotion = !view.flight.reducedMotion
      this.persist('motion', view.flight.reducedMotion ? 'reduced' : 'full')
      this.options()
    }
    $('pilot-label-toggle').onclick = () => {
      view.layer.labels = !view.layer.labels
      this.options()
    }
    $('pilot-pause').onclick = () => atlas.stop()
    $('pilot-back').onclick = () => this.back()
    $('pilot-clear').onclick = () => this.fold(false)
    $('pilot-reopen').onclick = () => this.fold(true)
    const changeSection = (section: Section) => {
      const s = this.selection!
      const rich = !!systemHost(s.id)
      s.section = !rich && s.section === section ? 'summary' : section
      s.scroll = 0
      s.paragraph = undefined
      this.refresh()
      if (!rich && s.section === 'details') $('pilot-body').scrollTop = $('pilot-body').scrollHeight
    }
    for (const section of ['summary', 'story', 'details', 'compare'] as const)
      $('pilot-' + section).onclick = () => changeSection(section)
    compactGuide.addEventListener('change', () => {
      if (!this.selection) return
      this.recordScroll()
      this.refresh()
    })
    $('sky-pin').onclick = $('pilot-pin').onclick = () => this.bookmark('atlas.pins', this.pins)
    $('sky-save').onclick = $('pilot-save').onclick = () =>
      this.bookmark(isCompanion(this.selection!.id) ? 'atlas.planets' : 'saved', this.saved)
    $('pilot-explore').onclick = () => this.explore()
    $('pilot-overview').onclick = () => {
      if (isJovian(atlas.destination)) this.go('jupiter', 7.4e6)
      else if (inAlpha(atlas.destination)) this.go('hyg-71456', 0.32 * PC)
      else this.go(systemHost(atlas.destination)!.id)
    }
    $('pilot-earth').onclick = $('pilot-home').onclick = () => this.go('earth')
    $('pilot-system').onclick = () => this.go('earth', 1.65e10)
    $('pilot-stars').onclick = () => this.go('earth', 9 * PC)
    $('pilot-galaxy').onclick = () => {
      this.pop()
      this.remember()
      if (this.selection) this.fold(false)
      atlas.travel(atlas.destination, galaxyRange)
      atlas.diskView('oblique')
      this.refresh()
    }
    for (const angle of ['top', 'side'] as const)
      $(angle === 'top' ? 'pilot-top' : 'pilot-edge').onclick = () => {
        this.pop()
        this.remember()
        atlas.diskView(angle)
        this.refresh()
      }
    $('pilot-plus').onclick = () => this.zoom(-0.9)
    $('pilot-minus').onclick = () => this.zoom(0.9)
    this.input(help)
    this.options()
    this.translate()

    const observer = new ResizeObserver(() => {
      this.dirty = true
    })
    for (const id of [
      'pilot-side',
      'pilot-comparisons',
      'pilot-model',
      'pilot-views',
      'pilot-zoom',
      'pilot-map',
      'pilot-settings',
      'pilot-finder',
      'pilot-caption',
      'pilot-pause',
    ])
      observer.observe($(id))
    window.addEventListener('resize', () => {
      view.resize()
      this.dirty = true
    })
  }

  private persist(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
      return true
    } catch {
      this.warn()
      return false
    }
  }
  private warn() {
    const alert = $('pilot-alert')
    alert.textContent = copy[this.lang].saveError
    alert.hidden = false
    clearTimeout(this.alertTimer)
    this.alertTimer = window.setTimeout(() => (alert.hidden = true), 3200)
  }
  private bookmark(key: string, list: Set<unknown>) {
    const id = this.selection!.id
    const remove = list.has(id)
    // Keep classic-only entries, including numeric satellite IDs, in the shared list.
    const previous = stored(key)
    if (!previous) return this.warn()
    const next = new Set(previous)
    if (remove) next.delete(id)
    else next.add(id)
    if (!this.persist(key, JSON.stringify([...next]))) return
    if (remove) list.delete(id)
    else list.add(id)
    if (key === 'atlas.pins' && !remove) this.landmarks = true
    this.options()
    if (this.sky.active || isDeep(id)) this.sky.mark(this.saved.has(id), this.pins.has(id))
    else this.inspector.mark(copy[this.lang], this.saved.has(id), this.pins.has(id))
  }
  private options() {
    for (const [key, value] of Object.entries({
      'label-toggle': this.view.layer.labels,
      landmarks: this.landmarks,
      orbits: this.view.layer.orbits,
      motion: this.view.flight.reducedMotion,
    }))
      $('pilot-' + key).setAttribute('aria-checked', String(value))
    this.root.classList.toggle('reduced', this.view.flight.reducedMotion)
    $('pilot-sun').setAttribute('aria-pressed', String(this.sun))
  }
  private translate() {
    const t = copy[this.lang]
    document.documentElement.lang = this.lang
    this.recordScroll()
    localize(this.root, t)
    text('pilot-language', this.lang === 'ru' ? 'EN' : 'RU')
    text(
      'pilot-catalog',
      t.catalog.replace('{count}', formatNumber(this.atlas.nearby.size, 0, this.lang)),
    )
    text('pilot-alert', t.saveError)
    if (this.panel === 'search') this.search.render(this.lang)
    delete $('pilot-pause').dataset.status
    this.refresh()
  }
  private pop(panel?: Panel) {
    if (panel === 'search') this.recordScroll()
    if (this.panel) {
      $('pilot-' + panels[this.panel]).hidden = true
      $('pilot-' + this.panel).setAttribute('aria-expanded', 'false')
      if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.popover'))
        document.activeElement.blur()
    }
    this.panel = panel
    $('pilot-side').hidden = panel === 'search'
    this.root.classList.toggle('searching', panel === 'search')
    if (panel) {
      $('pilot-' + panels[panel]).hidden = false
      $('pilot-' + panel).setAttribute('aria-expanded', 'true')
      if (panel === 'search') this.search.open(this.lang, this.sky.active)
    }
    this.dirty = true
  }

  private input(help: HTMLDialogElement) {
    const canvas = this.view.renderer.domElement
    let x = 0,
      y = 0,
      drag = false
    canvas.onpointerdown = (e) => {
      if (e.button !== 0) return
      if (this.panel) {
        this.pop()
        return
      }
      canvas.setPointerCapture(e.pointerId)
      x = e.clientX
      y = e.clientY
      drag = false
    }
    canvas.onpointermove = (e) => {
      if (!canvas.hasPointerCapture(e.pointerId)) return
      if (!drag && Math.hypot(e.clientX - x, e.clientY - y) < 3) return
      drag = true
      if (this.sky.active) this.sky.spin(e.clientX - x, e.clientY - y)
      else this.view.flight.spin(e.clientX - x, e.clientY - y)
      x = e.clientX
      y = e.clientY
    }
    canvas.onpointerup = (e) => {
      if (drag || e.button !== 0 || !canvas.hasPointerCapture(e.pointerId)) return
      if (this.quiet) this.toggle()
      else if (!this.sky.active) {
        const hit = this.atlas.pick(e.clientX, e.clientY)
        if (typeof hit === 'object') this.go(hit.id, hit.distance)
        else this.select(hit)
      }
    }
    window.addEventListener(
      'wheel',
      (e) => {
        if (
          help.open ||
          this.inspector.guide.viewer.open ||
          (e.target as Element).closest?.('[data-scroll],.popover')
        )
          return
        e.preventDefault()
        if (this.panel) this.pop()
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1
        this.zoom(Math.max(-0.9, Math.min(0.9, e.deltaY * unit * (e.ctrlKey ? 0.017 : 0.0045))))
      },
      { passive: false },
    )
    document.addEventListener('keydown', (e) => {
      if (help.open || e.isComposing) return
      if (this.inspector.guide.viewer.open) {
        if (e.code === 'Backspace') {
          e.preventDefault()
          this.inspector.guide.viewer.close()
        }
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyK') {
        e.preventDefault()
        if (this.quiet) this.toggle()
        this.pop('search')
        return
      }
      if (e.altKey || e.metaKey || e.ctrlKey) return
      if (e.code === 'Escape') {
        e.preventDefault()
        if (this.panel) this.pop()
        else if (this.quiet) this.toggle()
        else if (this.sky.active) this.exitSky()
        else if (this.selection?.open) this.fold(false)
        else this.select()
        return
      }
      if (this.panel === 'search' || e.target instanceof HTMLInputElement) return
      switch (e.code) {
        case 'KeyM':
          if (!e.repeat) {
            if (this.sky.active && this.sky.chart.mode === 'context' && $('sky-photo').hidden)
              this.exitSky()
            else this.openSky(this.sky.active && this.sky.chart.mode === 'context')
          }
          break
        case 'Space':
          if (!this.sky.active && (this.atlas.moving || this.atlas.paused)) {
            e.preventDefault()
            if (!e.repeat) this.atlas.stop()
          }
          break
        case 'KeyH':
          if (!e.repeat) this.toggle()
          break
        case 'KeyL':
          if (!this.quiet && !e.repeat) $('pilot-layers').click()
          break
        case 'KeyR':
          if (!e.repeat) $('pilot-home').click()
          break
        case 'Backspace':
          e.preventDefault()
          if (!e.repeat) this.back()
          break
        case 'Minus':
          this.zoom(0.9)
          break
        case 'Equal':
          this.zoom(-0.9)
          break
        case 'Enter':
          if (!(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement))
            this.explore()
          break
      }
    })
  }
  private toggle() {
    this.pop()
    this.quiet = !this.quiet
    this.root.classList.toggle('quiet', this.quiet)
    this.view.hidden = this.quiet
  }
  private recordScroll() {
    const s = this.selection
    if (!s?.open || isDeep(s.id) || $('pilot-side').hidden) return
    const body = $('pilot-body')
    s.scroll = body.scrollTop
    s.paragraph = undefined
    if (s.section !== 'story' || !s.scroll) return
    const top = body.getBoundingClientRect().top
    for (const [index, item] of body.querySelectorAll('#pilot-guide p').entries()) {
      const box = item.getBoundingClientRect()
      if (box.bottom > top) {
        s.paragraph = { index, fraction: (top - box.top) / box.height }
        break
      }
    }
  }
  private refresh() {
    const s = this.selection
    if (s?.section === 'compare' && !compactGuide.matches) {
      s.section = 'summary'
      s.scroll = 0
    }
    this.inspector.show(this.sky.active ? undefined : s, this.lang)
    this.sky.show(s, this.lang)
    if (s && (this.sky.active || isDeep(s.id))) this.sky.mark(this.saved.has(s.id), this.pins.has(s.id))
    else if (s) this.inspector.mark(copy[this.lang], this.saved.has(s.id), this.pins.has(s.id))
    $('pilot-back').toggleAttribute('disabled', this.history.length === 0)
    this.dirty = true
  }
  private remember() {
    this.recordScroll()
    this.history.push({
      camera: this.atlas.snapshot(),
      sky: this.sky.snapshot(),
      selection: this.selection && { ...this.selection },
    })
    if (this.history.length > 40) {
      // Retain a spatial return point even after a long run of sky searches.
      const lastMap = this.history.findLastIndex((step) => !step.sky)
      this.history.splice(lastMap === 0 ? 1 : 0, 1)
    }
  }
  private back() {
    const step = this.history.pop()
    if (!step) return
    this.pop()
    this.zoomStarted = -Infinity
    this.sky.restore(step.sky)
    this.atlas.restore(step.camera)
    this.selection = step.selection
    this.refresh()
  }
  private skyTarget(target?: DeepId): SkyObject | undefined {
    const id = target ?? this.selection?.id ?? this.atlas.destination
    const star = companion(id)?.host ?? id
    if (isStar(star)) {
      const { local } = this.atlas.nearby.get(star)!
      const { lon, lat } = angles(local)
      const ra = ((lon * 180) / Math.PI + 360) % 360
      const dec = (lat * 180) / Math.PI
      return {
        id: star,
        ra,
        dec,
        constellation: Constellation(ra / 15, dec).symbol,
        distance: local.length(),
      }
    }
    return this.view.deep.lookup.get(isDeep(id) ? id : 'dso-m42')
  }
  private openSky(photo: boolean, target?: DeepId) {
    this.pop()
    this.zoomStarted = -Infinity
    const o = this.skyTarget(target)
    if (!o) return this.pop('search')
    if (this.sky.chart.object?.id === o.id) {
      if (photo && isDeep(o.id) && !$('sky-photo').hidden) this.sky.chart.photo()
      else this.sky.chart.where()
    } else {
      this.remember()
      if (!this.sky.active) this.atlas.freeze()
      this.sky.open(o, photo)
    }
    this.selection = { id: o.id, open: true, section: 'summary', scroll: 0 }
    this.refresh()
  }
  private exitSky() {
    while (this.history.at(-1)?.sky) this.history.pop()
    this.back()
  }
  private fold(open: boolean) {
    if (!this.selection) return
    this.recordScroll()
    this.selection.open = open
    this.refresh()
  }
  private select(id?: Anchor) {
    if (this.sky.active && isDeep(id)) return this.openSky(true, id)
    this.pop()
    this.zoomStarted = -Infinity
    if (id) {
      this.atlas.freeze()
      if (this.selection && id !== this.selection.id) this.remember()
      if (this.sky.active) this.sky.restore()
      this.selection =
        this.selection?.id === id
          ? { ...this.selection, open: true }
          : { id, open: true, section: 'summary', scroll: 0 }
    } else this.selection = undefined
    this.refresh()
  }
  private go(id: Anchor, distance?: number, home = id === 'earth' && distance === undefined) {
    this.pop()
    this.remember()
    if (this.sky.active) this.sky.restore()
    this.selection = undefined
    this.refresh()
    if (home) this.atlas.home()
    else this.atlas.travel(id, distance)
  }
  private explore() {
    if (!this.selection) return
    const id = this.selection.id
    if (isDeep(id) || (this.sky.active && isStar(id))) {
      if (isDeep(id) && !this.atlas.markers.has(id)) return this.openSky(true)
      this.pop()
      this.remember()
      this.sky.restore()
      this.selection.open = false
      this.atlas.locate(id)
      this.refresh()
      return
    }
    const action = this.inspector.action(id)
    if (action === 'return') this.go(companion(id)!.host)
    else if (action === 'closer') this.go(id, radius(id) * 5)
    else if (action === 'overview' && !systemHost(id)!.planets.length) this.go('hyg-71456', 0.32 * PC)
    else this.go(id, undefined, false)
  }
  private zoom(amount: number) {
    if (!amount) return
    if (this.sky.active) return this.sky.zoom(amount)
    const now = performance.now()
    const continuation = now - this.zoomStarted < 220
    this.zoomStarted = -Infinity
    if (amount < 0 && continuation && this.atlas.automatic && !this.atlas.paused) {
      this.zoomStarted = now
      return
    }
    if (amount < 0 && this.selection) {
      const { id } = this.selection
      if (
        id === this.atlas.anchor &&
        !this.atlas.automatic &&
        this.view.flight.distance <= this.atlas.framing(id)
      ) {
        this.remember()
        this.select()
        this.atlas.zoom(amount)
        return
      }
      this.explore()
      this.zoomStarted = now
      return
    }
    if (this.selection?.open) this.fold(false)
    this.atlas.zoom(amount)
  }

  private caption() {
    const a = this.atlas,
      f = this.view.flight,
      d = f.distance,
      lang = this.lang,
      t = copy[lang]
    const id = a.destination
    const spatial = a.mix > 0.5
    const disk = d >= 10000 * PC
    const arm = d >= 250 * PC
    const host = systemHost(id)
    const wide = !host && !isDeep(id) && !isStar(id) && d > 5e8 && (!a.automatic || a.widening)
    const lunar = id === 'earth' && !wide && d > 8e5 && d < 8e6
    const group = inAlpha(id)
      ? t.alpha
      : host && host.id !== id
        ? title(host.id, lang)
        : isStar(id)
          ? t.nearby
          : wide
            ? t.galaxy
            : isJovian(id)
              ? t.jovian
              : t.solar
    const name = isDeep(id)
      ? skyTitle(this.view.deep.lookup.get(id)!, lang)
      : wide
        ? spatial
          ? t.nearby
          : t.solar
        : lunar
          ? t.orbit
          : title(id, lang)
    text(
      'pilot-context',
      a.automatic
        ? a.paused
          ? t.pause
          : t.flight
        : disk
          ? t.spiral
          : arm || isDeep(id)
            ? t.galaxy
            : group,
    )
    text('pilot-title', disk ? t.galaxy : arm ? t.localArm : name)
    const star = !a.automatic
      ? host
        ? a.nearby.get(host.id)
        : isStar(id)
          ? a.nearby.get(id)
          : undefined
      : undefined
    const description =
      arm || isDeep(id) ? t.toMap : star ? t.fromSun : wide || a.automatic ? t.toMap : t.toCenter
    text(
      'pilot-range',
      description + ' · ' + formatDistance(!arm && star ? star.local.length() : d, lang),
    )
    const local = a.systems.local
    $('pilot-views').hidden = !disk
    $('pilot-model').hidden = !local && d <= 45 * PC
    if (d > 45 * PC) {
      text(
        'pilot-model',
        a.galaxy.failed
          ? t.missing
          : a.cloud.groups.length
            ? t.rings
            : a.grouped
              ? t.reconstruction
              : t.mixed,
      )
      $('pilot-model').title = t.aboutDisk
    }
    if (local) {
      const t = systemCopy[lang]
      const p = companion(id)
      const body = p && !p.radius ? t.marker : t.model
      const label =
        !local.planets.length || (d < radius(local.id) * 40 && !p)
          ? t.model
          : (p ? body : t.scheme) + ' · ' + t.illustrative
      text('pilot-model', label)
      $('pilot-model').title = (local.planets.length ? t.guide + ' ' : '') + t.modelNote
    }
    const active = arm
      ? 'galaxy'
      : spatial
        ? 'stars'
        : d > 1e7 || !['earth', 'moon'].includes(id)
          ? 'system'
          : 'earth'
    if (this.root.dataset.step !== active) {
      this.root.dataset.step = active
      for (const el of $('pilot-path').querySelectorAll('button'))
        el.setAttribute('aria-current', String(el.id === 'pilot-' + active))
    }
    const perPixel = (2 * d * Math.tan((f.camera.fov * Math.PI) / 360)) / innerHeight
    const raw = perPixel * 125
    const unit = raw >= LY * 0.1 ? LY : raw >= AU * 0.1 ? AU : 1
    const power = 10 ** Math.floor(Math.log10(raw / unit))
    const size = ([5, 2, 1].find((n) => n * power <= raw / unit) ?? 1) * power * unit
    const caption = formatDistance(size, lang)
    const scale = $('pilot-scale')
    if (scale.firstElementChild!.textContent !== caption) {
      scale.firstElementChild!.textContent = caption
      tip(scale, t.scale + ' · ' + caption)
    }
    const bar = scale.lastElementChild as HTMLElement
    bar.style.width = size / perPixel + 'px'
    const pause = $('pilot-pause')
    pause.hidden = !a.automatic
    const status = a.paused ? t.play : t.pause
    if (pause.dataset.status !== status) {
      pause.dataset.status = status
      pause.innerHTML = icon(a.paused ? Play : Pause, 15) + status
    }
  }

  update() {
    const a = this.atlas
    this.root.dataset.moving = String(this.sky.active ? this.sky.chart.moving : a.moving)
    if (this.sky.active) return
    this.root.dataset.anchor = a.anchor === proxima ? 'proxima' : a.anchor
    if (this.quiet) return
    this.caption()
    const selected = this.selection
    if (selected?.open && !isDeep(selected.id)) this.inspector.readout(selected.id, this.lang)
    const inSystem = this.view.flight.distance < (isJovian(a.destination) ? 5e7 : 1.5 * PC)
    this.inspector.family(this.lang, !selected && inSystem && !a.automatic)
    if (this.dirty) {
      const ids = [
        'pilot-side',
        'pilot-zoom',
        'pilot-caption',
        'pilot-pause',
        'pilot-comparisons',
        'pilot-model',
        'pilot-views',
      ]
      if (this.panel) ids.push('pilot-' + panels[this.panel])
      this.obstacles = ids.map((id) => $(id).getBoundingClientRect()).filter((box) => box.height)
      this.dirty = false
    }
    this.labels.update(
      this.lang,
      selected?.id,
      this.landmarks ? this.pins : emptyPins,
      this.view.layer.labels,
      this.sun,
      this.obstacles,
    )
  }
}
