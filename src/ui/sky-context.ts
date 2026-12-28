import { ArrowLeft, LocateFixed } from 'lucide'
import type { DeepObject } from '../astro/deep'
import { archive } from '../engine/deep'
import { isDeep } from '../engine/destinations'
import { constellation, depthComparison, skyRegion } from '../engine/sky-context'
import type { Flight } from '../render/camera'
import { direction } from '../render/coordinates'
import type { Observatory } from '../render/scene'
import { byId as $, esc, icon } from './layout'
import { nice } from './readouts'
import { setArchive } from './deep'
import { drawLocator } from './sky-locator'
import './sky-context.css'

function depthNote(obj: DeepObject) {
  const depth = depthComparison(obj)
  if (!depth) return 'В каталоге нет оценки расстояния. Показано только направление.'
  const { ly, ratio, reference, farther } = depth
  const distance = ly >= 1e6 ? nice(ly / 1e6, Number.isInteger(ly / 1e6) ? 0 : 1) + ' млн' : nice(ly)
  const value = Number(ratio.toFixed(ratio < 10 ? 1 : 0))
  const factor = nice(value, Number.isInteger(value) ? 0 : 1)
  const times =
    new Intl.PluralRules('ru').select(value) === 'one' ||
    new Intl.PluralRules('ru').select(value) === 'many'
      ? 'раз'
      : 'раза'
  return (
    '<b>≈ ' +
    distance +
    ' св. лет от Земли</b><span>Примерно в ' +
    factor +
    ' ' +
    times +
    ' ' +
    (farther ? 'дальше' : 'ближе') +
    ', чем ' +
    reference +
    '.</span>'
  )
}

export class SkyContext {
  private original?: Flight
  private opened = false
  private cinematic = false
  private returning = false
  private returnStarted = 0
  private enabled = false
  private images = false
  constructor(private view: Observatory) {
    $('facts').insertAdjacentHTML(
      'beforebegin',
      `
      <section id="sky-position" hidden>
        <div id="sky-address"></div>
        <div id="sky-depth"></div>
        <canvas id="sky-locator" aria-label="Объект и поле зрения на карте всего неба"></canvas>
        <div id="sky-key"><span>Цель</span><span>Поле зрения</span><span>Плоскость Галактики</span></div>
        <div id="sky-caption"></div>
      </section>`,
    )
    $('hud').insertAdjacentHTML(
      'beforeend',
      `
      <div id="sky-tools" hidden class="box">
        <button id="sky-wide" title="Окружение · 42°">Созвездие</button>
        <button id="sky-near" title="Окрестности · 6°">Ближе</button>
        <button id="sky-aim" title="Цель в центре" aria-label="Цель в центре">${icon(LocateFixed, 16)}</button>
        <button id="sky-return">${icon(ArrowLeft, 15)}<span></span></button>
      </div>`,
    )
    $('sky-return').onclick = () => this.exit()
    $('sky-aim').onclick = () => this.aim(this.view.flight.camera.fov)
    $('sky-wide').onclick = () => this.aim(42)
    $('sky-near').onclick = () => this.aim(6)
  }
  unlock() {
    this.returning = false
  }
  get active() {
    return !!this.original
  }
  private aim(degrees: number, instant = false) {
    const { view } = this,
      id = view.flight.focus
    if (!isDeep(id)) return
    this.returning = false
    const obj = view.deep.lookup.get(id)!
    view.flight.aim(
      id,
      direction((obj.ra * Math.PI) / 180, (obj.dec * Math.PI) / 180),
      view.sky.frame,
      degrees,
      instant,
    )
  }
  open() {
    const { view } = this,
      id = view.flight.focus
    if (!isDeep(id) || this.active) return
    const obj = view.deep.lookup.get(id)!
    this.original = view.flight
    view.flight = view.flight.fork()
    // Freeze residual pan and zoom easing at the exact displayed frame.
    this.original.restore(this.original.pose())
    this.opened = !$('archive').hidden
    this.cinematic = view.cinematic
    this.enabled = view.layer.deep
    this.images = view.layer.images
    view.layer.deep = true
    view.deep.context = true
    view.cinematic = false
    $('hud').classList.remove('cinema')
    if (this.opened) setArchive(view, id, false)
    $('hud').classList.add('sky-context')
    $('sky-tools').hidden = $('sky-position').hidden = false
    $('where').hidden = true
    const photo = !!view.deep.fields.get(id) && view.layer.images
    $('sky-return').querySelector('span')!.textContent = this.opened || photo ? 'К снимку' : 'Вернуться'
    $('sky-address').innerHTML =
      '<b>Созвездие · ' + esc(constellation(obj)) + '</b><span>' + esc(skyRegion(obj)) + '</span>'
    $('sky-depth').innerHTML = depthNote(obj)
    this.caption()
    // A standalone image has no angular field. Its hidden sky camera may
    // still point at an unrelated target when the image first appears.
    this.aim(42, this.opened)
  }
  caption() {
    const { view } = this,
      id = view.flight.focus
    if (!isDeep(id) || !this.active) return
    const photo = view.layer.images && view.layer.deep && view.deep.fields.has(id)
    $('sky-caption').textContent = archive[id]
      ? 'Показано направление. У архивного снимка отдельный масштаб.'
      : photo
        ? 'Рамка показывает границы снимка. Видимые рядом звёзды могут быть гораздо ближе.'
        : 'Положение на небе с Земли. Близость в кадре не определяет расстояние в пространстве.'
  }
  exit() {
    const prev = this.original
    if (!prev || this.returning || this.opened || prev.reducedMotion) {
      this.clear()
      return
    }
    const { lon, lat, fov, id } = prev.pose()
    if (isDeep(id)) {
      this.view.flight.aim(id, direction(lon, lat).negate(), this.view.sky.frame, fov)
      this.returning = true
      this.returnStarted = performance.now()
    }
  }
  clear() {
    const prev = this.original
    if (!prev) return
    prev.reducedMotion = this.view.flight.reducedMotion
    this.view.flight = prev
    this.view.cinematic = this.cinematic
    this.view.layer.deep = this.enabled
    this.view.layer.images = this.images
    this.view.deep.context = false
    this.original = undefined
    this.returning = false
    $('hud').classList.toggle('cinema', this.cinematic)
    $('hud').classList.remove('sky-context')
    $('sky-tools').hidden = $('sky-position').hidden = true
    $('where').hidden = false
    if (this.opened) setArchive(this.view, prev.focus, true)
  }
  update() {
    const { view } = this,
      id = view.flight.focus
    if (!this.original || !isDeep(id)) return
    if (this.returning) {
      const p = this.original.pose(),
        q = view.flight.pose()
      if (
        performance.now() - this.returnStarted > 1800 ||
        (Math.abs(Math.log(p.fov / q.fov)) < 0.001 &&
          direction(p.lon, p.lat).angleTo(direction(q.lon, q.lat)) < 0.00001)
      ) {
        this.clear()
        return
      }
    }
    const obj = view.deep.lookup.get(id)!
    const locator = $('sky-locator') as HTMLCanvasElement
    if (!view.hidden) drawLocator(locator, view, obj)
    const fov = view.flight.camera.fov
    $('sky-wide').classList.toggle('active', Math.abs(fov - 42) < 0.5)
    $('sky-near').classList.toggle('active', Math.abs(fov - 6) < 0.2)
  }
}
