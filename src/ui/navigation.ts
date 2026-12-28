import {
  ArrowLeft,
  ChevronRight,
  Compass,
  Eye,
  Navigation as Arrow,
  Orbit,
  Pause,
  Pin,
  Play,
  Ruler,
  X,
} from 'lucide'
import {
  AU,
  isDeep,
  isMap,
  isOverview,
  isSky,
  majorIds,
  galilean,
  overviews,
  visitorIds,
  parentView,
  type Overview,
  type Target,
} from '../engine/destinations'
import { lineage, nearest, overviewFor, primary, scaleBar } from '../engine/navigation'
import type { Flight } from '../render/camera'
import type { Observatory } from '../render/scene'
import { byId as $, esc, icon, button } from './layout'
import { label, km, nice, toId } from './readouts'
import { jumpBar } from './atlas'
import { Landmarks } from './landmarks'
import { SkyContext } from './sky-context'
import { setArchive } from './deep'
import './navigation.css'

const range = (n: number) => (n < 1 ? nice(n * 1000, 1) + ' м' : km(n))
const solar = (id: Target) => !isSky(id) && !isMap(id)
const bodies: Target[] = ['sun', ...majorIds, 'moon', ...galilean, 25544, ...visitorIds]
type Saved = { flight: Flight; selected: Target; locked?: Target; previousTarget?: Target }
type Hooks = {
  date: () => Date
  close: () => void
  toast: (text: string) => void
  selected: () => Target
  select: (id: Target) => void
}

export class Navigation {
  readonly sky: SkyContext
  private original?: Flight
  private chart?: Saved
  private photo?: { flight: Flight; archive: boolean; images: boolean }
  private history: Saved[] = []
  private origin?: Target
  private locked?: Target
  private pins = new Set<Target>()
  private keys = new Set<string>()
  private landmarks: Landmarks
  private cinematic = false
  private orbits = false
  private previousTarget?: Target
  private returning?: { flight: Flight; then?: () => void }

  constructor(
    private view: Observatory,
    private ui: Hooks,
  ) {
    const hud = $('hud')
    $('left').insertAdjacentHTML(
      'beforeend',
      `
      <div id="actions" hidden>
        <div id="route-info"></div>
        <div id="actions-row"><button id="look-at">${icon(Eye, 16)}Посмотреть</button><button id="fly-to">${icon(Arrow, 15)}Лететь</button></div>
        <button id="overview">${icon(Orbit, 16)}Показать в системе</button>
        ${button('pin', 'Закрепить ориентир', Pin, 16)}
        <div id="occlusion" hidden></div>
      </div>`,
    )
    hud.insertAdjacentHTML(
      'beforeend',
      `
      <div id="position-tools">
        <button class="flat" id="nav-back" title="Назад · Backspace" hidden>${icon(ArrowLeft, 16)}<span>Назад</span></button>
        <button class="flat" id="where" title="Где я? · M">${icon(Compass, 17)}Где я?</button>
        <span id="representation" hidden></span>
      </div>
      <div id="transit" class="box" hidden>
        <span id="route"></span>
        <button id="pause-flight"></button>
        <select id="tempo" aria-label="Темп полёта" title="Темп полёта камеры">
          <option value="0.5">0,5×</option><option value="1" selected>1×</option><option value="2">2×</option>
        </select>
        <i></i>
      </div>
      <section id="map-tools" hidden>
        <div id="map-head" class="box">
          <span id="map-title"></span>
          <button id="map-top">Сверху</button>
          <button id="map-side">Сбоку</button>
          <button id="exit-map" title="Вернуться к виду · Esc">${icon(X, 16)}Вернуться</button>
        </div>
        <div id="map-scale"><span></span><i></i><small>В плоскости центра · размеры меток условные</small></div>
        <div id="overlap-tip" hidden>Метки близко · поверните обзор</div>
      </section>`,
    )
    $('facts').insertAdjacentHTML(
      'beforebegin',
      `
      <div id="location" hidden>
        <div class="micro">Наблюдатель</div>
        <button id="observer-place" title="Показать окрестности наблюдателя"></button>
        <div class="micro">Цель</div>
        <div id="hierarchy"></div>
        <div id="observer-distance"></div>
        <details id="ruler"><summary>${icon(Ruler, 16)} Между центрами</summary>
          <div><select id="measure-a" aria-label="Первое тело"></select><select id="measure-b" aria-label="Второе тело"></select></div>
          <output id="between"></output>
        </details>
      </div>`,
    )
    this.sky = new SkyContext(view)
    this.landmarks = new Landmarks(
      view,
      (id) => this.inspect(id),
      (scope) => (scope ? this.open(scope) : this.open(undefined, true)),
    )
    $('where').onclick = () => {
      this.ui.close()
      if (this.sky.active) this.sky.exit()
      else if (isDeep(this.ui.selected())) this.sky.open()
      else if (this.original) this.exit()
      else this.open(undefined, true)
    }
    $('overview').onclick = () => this.open()
    $('exit-map').onclick = () => this.exit()
    $('observer-place').onclick = () => this.open(undefined, true)
    $('nav-back').onclick = () => this.back()
    $('look-at').onclick = () => this.look()
    $('fly-to').onclick = () => this.fly()
    $('pin').onclick = () => {
      const id = ui.selected()
      if (this.pins.has(id)) this.pins.delete(id)
      else this.pins.add(id)
      this.refresh()
    }
    $('map-top').onclick = () => this.view.flight.orient('top')
    $('map-side').onclick = () => this.view.flight.orient('side')
    $('pause-flight').onclick = () => {
      const f = this.view.flight
      if (f.rolling) {
        this.locked = undefined
        f.paused = !f.paused
      }
      this.transport()
    }
    $('tempo').onchange = () => {
      this.view.flight.tempo = Number(($('tempo') as HTMLSelectElement).value)
    }
    view.flight.reducedMotion =
      localStorage.getItem('motion') === 'reduced' ||
      (!localStorage.getItem('motion') && matchMedia('(prefers-reduced-motion: reduce)').matches)
    window.addEventListener('blur', () => this.keys.clear())
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
  }

  get inMap() {
    return !!this.original
  }
  get observer() {
    return this.original ?? this.view.flight
  }
  get inChart() {
    return !solar(this.view.flight.focus)
  }
  private name = (id: Target) => label(this.view, id)

  private remember() {
    const f = this.observer
    this.history.push({ flight: f.fork(), selected: f.focus })
    if (this.history.length > 24) this.history.shift()
  }
  private restore(state: Saved) {
    const d = this.ui.date()
    this.view.compute(d)
    if (!this.view.at(state.flight.focus, d)) {
      this.ui.toast('Нет положения для возврата на эту дату')
      return false
    }
    this.returning = undefined
    this.origin = undefined
    this.locked = state.locked
    this.previousTarget = state.previousTarget
    state.flight.tempo = this.view.flight.tempo
    state.flight.reducedMotion = this.view.flight.reducedMotion
    this.view.sky.selected = undefined
    this.sync(state.flight, d)
    if (
      !this.inChart &&
      !state.flight.reducedMotion &&
      !state.flight.rolling &&
      state.flight.mode !== 'free' &&
      this.view.focus(state.flight.focus, d)
    ) {
      this.view.flight.restore(state.flight.pose())
      this.returning = { flight: state.flight }
    } else this.view.flight = state.flight
    this.ui.select(state.selected)
    return true
  }
  enterChart(target: Target) {
    // When a neighbor is selected, keep moving from the displayed sky.
    // Back first recovers the source photo and then the solar observer.
    if (this.sky.active) {
      const current = this.view.flight
      this.sky.clear()
      if (target !== current.focus) {
        this.photo = {
          flight: this.view.flight,
          archive: !$('archive').hidden,
          images: this.view.layer.images,
        }
        this.view.flight = current
      }
    }
    if (this.inChart) return
    this.leave()
    this.chart = {
      flight: this.view.flight.fork(),
      selected: this.ui.selected(),
      locked: this.locked,
      previousTarget: this.previousTarget,
    }
    this.locked = this.previousTarget = undefined
  }
  leaveChart() {
    this.sky.clear()
    if (!this.inChart || !this.chart) return
    const saved = this.chart
    this.chart = undefined
    this.photo = undefined
    if (!this.restore(saved)) {
      this.view.focus('earth', this.ui.date(), true)
      this.ui.select('earth')
    }
  }
  back() {
    this.ui.close()
    if (this.inMap) {
      this.exit()
      return
    }
    if (this.sky.active) {
      this.sky.exit()
      return
    }
    if (this.inChart) {
      if (this.photo) {
        const { flight, archive, images } = this.photo
        this.photo = undefined
        this.view.sky.selected = undefined
        flight.reducedMotion = this.view.flight.reducedMotion
        this.view.flight = flight
        this.view.layer.images = images
        this.ui.select(flight.focus)
        setArchive(this.view, flight.focus, archive)
      } else this.leaveChart()
      return
    }
    if (this.previousTarget !== undefined) {
      const target = this.previousTarget
      this.previousTarget = undefined
      this.ui.select(target)
      return
    }
    const last = this.history.at(-1)
    if (last && this.restore(last)) {
      this.history.pop()
      this.refresh()
    }
  }
  inspect(id: Target) {
    this.ui.close()
    if (this.inChart) this.leaveChart()
    if (this.returning) this.returning.then = undefined
    if (isOverview(id)) {
      this.open(id)
      return
    }
    if (!solar(id)) return
    if (this.ui.selected() !== id) this.previousTarget ??= this.ui.selected()
    if (id === this.previousTarget) this.previousTarget = undefined
    this.locked = undefined
    this.ui.select(id)
  }
  private look() {
    if (this.inMap) {
      this.exit(() => this.look())
      return
    }
    const id = this.ui.selected(),
      d = this.ui.date()
    this.leave()
    this.view.compute(d)
    const p = this.view.at(id, d)
    if (!p) {
      this.ui.toast('Положение недоступно на эту дату')
      return
    }
    this.remember()
    this.previousTarget = undefined
    this.locked = id
    this.view.flight.lookAt(p)
    this.refresh()
  }
  fly() {
    if (this.inMap) {
      this.exit(() => this.fly())
      return
    }
    const id = this.ui.selected(),
      d = this.ui.date()
    this.leave()
    this.view.compute(d)
    if (!this.view.at(id, d)) {
      this.ui.toast('Положение недоступно на эту дату')
      return
    }
    this.remember()
    this.previousTarget = undefined
    this.locked = undefined
    this.origin = this.view.flight.focus
    this.view.focus(id, d)
    this.refresh()
  }

  open(requested?: Overview, local = false) {
    this.ui.close()
    if (this.inChart) this.leaveChart()
    const { view } = this,
      d = this.ui.date(),
      target = this.ui.selected()
    view.compute(d)
    if (!this.original) {
      this.returning = undefined
      this.original = view.flight
      view.flight = view.flight.fork()
      this.cinematic = view.cinematic
      this.orbits = view.layer.orbits
      view.cinematic = false
      view.layer.orbits = true
      $('hud').classList.remove('cinema')
      $('hud').classList.add('mapping')
      $('map-tools').hidden = $('location').hidden = false
      const choices = new Set([...bodies, target, this.original.focus])
      const options = [...choices]
        .filter((id) => !isOverview(id) && view.at(id, d))
        .map((id) => '<option value="' + id + '">' + esc(this.name(id)) + '</option>')
        .join('')
      const a = $('measure-a') as HTMLSelectElement,
        b = $('measure-b') as HTMLSelectElement
      a.innerHTML = b.innerHTML = options
      a.onchange = b.onchange = () => this.readout(this.ui.date())
      a.value = String(
        this.original.focus === target
          ? parentView(target) === 'jovian' && target !== 'jupiter'
            ? 'jupiter'
            : target === 'earth'
              ? 'moon'
              : 'earth'
          : primary(this.original.focus),
      )
      b.value = String(target)
    }
    const fit = overviewFor(this.original.eye, target, (id) => view.at(id, d), local)
    const scope = requested ?? fit.scope
    view.focus(scope, d)
    if (!requested) view.flight.fit(fit.radius)
    $('map-title').textContent = overviews[scope].name
    this.refresh()
  }
  leave() {
    this.returning = undefined
    if (!this.original) return
    this.view.flight = this.original
    this.original = undefined
    this.view.cinematic = this.cinematic
    this.view.layer.orbits = this.orbits
    $('hud').classList.toggle('cinema', this.cinematic)
    $('hud').classList.remove('mapping')
    $('map-tools').hidden = $('location').hidden = true
    this.refresh()
  }
  exit(then?: () => void) {
    const from = this.view.flight,
      original = this.original
    this.leave()
    if (!original || original.rolling || original.reducedMotion || original.mode === 'free') {
      then?.()
      return
    }
    // Interpolate back to the original pose, then resume its tracking and inertia.
    const d = this.ui.date()
    this.view.flight = from
    if (this.view.focus(original.focus, d)) {
      from.restore(original.pose())
      this.returning = { flight: original, then }
    } else {
      this.view.flight = original
      then?.()
    }
  }
  refresh() {
    const id = this.ui.selected()
    $('actions').hidden = !solar(id) || isOverview(id)
    $('where').hidden = (!solar(id) && !isDeep(id)) || this.inMap || this.sky.active
    $('where').innerHTML = icon(Compass, 17) + (isDeep(id) ? 'Где это?' : 'Где я?')
    $('where').title = (isDeep(id) ? 'Показать на небе' : 'Где я?') + ' · M'
    $('nav-back').hidden =
      !this.inMap && !this.inChart && this.history.length === 0 && this.previousTarget === undefined
    const pinned = this.pins.has(id)
    $('pin').setAttribute('aria-pressed', String(pinned))
    $('pin').title = pinned ? 'Открепить ориентир' : 'Закрепить ориентир'
    $('pin').setAttribute('aria-label', $('pin').title)
    $('hud').classList.toggle('preview', solar(id) && id !== this.observer.focus)
    if (this.inMap) {
      const chain = lineage(id)
      $('hierarchy').innerHTML = chain
        .map(
          ({ body, scope }) =>
            '<button data-scope="' +
            scope +
            '" data-body="' +
            body +
            '" title="' +
            esc(overviews[scope].name) +
            '">' +
            esc(this.name(body)) +
            '</button>',
        )
        .join(icon(ChevronRight, 12))
      for (const link of $('hierarchy').querySelectorAll<HTMLButtonElement>('button')) {
        link.onclick = () => this.open(link.dataset.scope as Overview)
      }
      const b = $('measure-b') as HTMLSelectElement
      if (!$('ruler').hasAttribute('open')) b.value = String(id)
    }
    jumpBar(this.view, this.inMap ? this.view.flight.focus : id)
    if (this.inMap)
      for (const button of $('jump').querySelectorAll<HTMLElement>('[data-id]'))
        button.classList.toggle('selected', button.dataset.id === String(id))
    this.transport()
  }
  transport() {
    const f = this.view.flight
    const active = f.rolling && !this.inMap && !this.inChart
    $('transit').hidden = !active
    if (!active) return
    const pause = $('pause-flight')
    if (pause.dataset.paused !== String(f.paused)) {
      pause.dataset.paused = String(f.paused)
      pause.innerHTML = f.paused ? icon(Play, 15) + 'Продолжить' : icon(Pause, 15) + 'Остановить камеру'
      pause.title = 'Пауза камеры · P'
    }
    const start = this.returning ? 'Возврат' : this.name(this.origin ?? f.departing ?? f.focus)
    const route = start + ' → ' + this.name(f.focus)
    if ($('route').textContent !== route) $('route').textContent = route
    ;($('tempo') as HTMLSelectElement).value = String(f.tempo)
    $('transit').style.setProperty('--progress', String(f.progress))
  }
  private sync(f: Flight, d: Date) {
    const center = this.view.at(f.focus, d)
    if (!center) return
    f.update(
      0,
      center,
      this.cinematic,
      this.view.worlds.reference(f.focus),
      f.departing === undefined ? undefined : this.view.at(f.departing, d),
    )
  }
  key(e: KeyboardEvent) {
    const f = this.view.flight
    if (
      f.mode !== 'free' ||
      this.inMap ||
      this.inChart ||
      ![
        'ArrowUp',
        'ArrowDown',
        'ArrowRight',
        'ArrowLeft',
        'PageUp',
        'PageDown',
        'KeyW',
        'KeyS',
        'KeyA',
        'KeyD',
        'KeyQ',
        'KeyE',
      ].includes(e.code)
    )
      return false
    this.keys.add(e.code)
    this.unlock()
    return true
  }
  unlock() {
    this.sky.unlock()
    this.locked = undefined
    this.returning = undefined
  }
  before(d: Date, dt: number) {
    const f = this.view.flight
    if (this.original || this.returning || this.locked !== undefined) this.view.compute(d)
    if (this.original) this.sync(this.original, d)
    if (this.returning && !f.rolling) {
      const { flight, then } = this.returning
      flight.tempo = f.tempo
      this.view.flight = flight
      this.returning = undefined
      this.sync(flight, d)
      then?.()
      return
    }
    if (f.mode === 'free' && !this.inMap && !this.inChart) {
      const held = (a: string, b: string) => Number(this.keys.has(a) || this.keys.has(b))
      f.translate(
        held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA'),
        held('PageUp', 'KeyE') - held('PageDown', 'KeyQ'),
        held('ArrowUp', 'KeyW') - held('ArrowDown', 'KeyS'),
        dt,
      )
    } else this.keys.clear()
    if (!this.inMap && this.locked !== undefined && !this.returning) {
      const p = this.view.at(this.locked, d)
      if (p) f.lookAt(p)
    }
  }
  labels(d: Date, show: boolean) {
    const f = this.view.flight
    const tips = this.inMap || show
    $('markers').hidden = !tips || this.view.hidden
    if (tips && !this.view.hidden)
      this.landmarks.update(
        d,
        this.ui.selected(),
        this.original,
        f.rolling ? (this.origin ?? f.departing) : undefined,
        this.pins,
        this.locked !== undefined || f.focus !== this.ui.selected() || f.mode === 'free',
      )
  }
  readout(d: Date) {
    const id = this.ui.selected(),
      f = this.view.flight,
      obs = this.observer
    const note = $('representation')
    note.hidden = !this.inChart
    if (this.inChart) {
      this.sky.update()
      note.textContent = isMap(id)
        ? 'Карта галактик · 2MRS'
        : !$('archive').hidden
          ? 'Архивный снимок'
          : isDeep(id)
            ? 'Небо с Земли'
            : 'Карта направлений'
      return
    }
    if (!f.rolling && !this.inMap) this.origin = undefined
    const at = (key: Target) => this.view.at(key, d)
    const p = at(id)
    const distance = p ? range(obs.eye.distanceTo(p)) : 'нет данных'
    $('distance').lastElementChild!.textContent = 'До цели · ' + distance
    $('occlusion').hidden = true
    if (!this.inMap) {
      const preview = id !== f.focus || f.mode === 'free' || this.locked !== undefined
      $('route-info').textContent = preview && !f.rolling ? 'Опорный объект · ' + this.name(f.focus) : ''
      if (preview && p) {
        const blocker = this.view.occluder(p)
        if (blocker !== undefined && blocker !== id) {
          $('occlusion').textContent = 'Цель заслоняет ' + this.name(blocker)
          $('occlusion').hidden = false
        }
      }
      return
    }
    $('route-info').textContent = ''
    const near = nearest(obs.eye, new Set([...bodies, obs.focus]), at)
    $('observer-place').textContent = this.name(near.body) + ' · ' + range(near.distance)
    $('observer-distance').textContent =
      (innerWidth <= 1080 ? 'До цели · ' : 'От камеры до цели · ') + distance
    const a = at(toId(($('measure-a') as HTMLSelectElement).value)),
      b = at(toId(($('measure-b') as HTMLSelectElement).value))
    $('between').textContent = a && b ? range(a.distanceTo(b)) : 'Нет данных на эту дату'
    const bar = scaleBar(f.distance, f.camera.fov, innerHeight)
    $('map-scale').querySelector('i')!.style.width = bar.pixels + 'px'
    $('map-scale').querySelector('span')!.textContent =
      bar.unit === AU ? nice(bar.size, bar.size < 1 ? 2 : 0) + ' а.е.' : range(bar.size)
  }
}
