import type { Vector3 } from 'three'
import {
  galilean,
  isJovian,
  isOverview,
  isVisitor,
  majorIds,
  type Overview,
  type Target,
} from '../engine/destinations'
import { screenDirection } from '../engine/navigation'
import type { Flight } from '../render/camera'
import type { Observatory } from '../render/scene'
import { byId as $ } from './layout'
import { label } from './readouts'

type Point = { x: number; y: number }
type Box = Point & { width: number }
type Marker = {
  key: Target | 'observer'
  name: string
  point: Vector3
  role?: string
  scope?: Overview
  priority?: boolean
}
const nearby: Target[] = [25544, 20580, 48274, 27424, 40697, 43013]
const colors: Partial<Record<Target, string>> = {
  sun: '#ffda8b',
  earth: '#78d6ff',
  mars: '#ff9767',
  jupiter: '#f3c59a',
  saturn: '#fbe0ad',
  venus: '#ffcb72',
  uranus: '#85fdfd',
  neptune: '#819fff',
}
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export class Landmarks {
  private nodes = new Map<Marker['key'], HTMLElement>()
  private actions = new Map<Marker['key'], () => void>()
  constructor(
    private view: Observatory,
    private inspect: (id: Target) => void,
    private expand: (scope?: Overview) => void,
  ) {}

  update(
    date: Date,
    selected: Target,
    observer: Flight | undefined,
    departure: Target | undefined,
    pins: Set<Target>,
    pointer: boolean,
  ) {
    const view = this.view,
      f = view.flight
    const map = !!observer
    const active = new Set<Marker['key']>()
    const used: Box[] = []
    const dots: Point[] = []
    let crowded = false
    const at = (id: Target) => view.at(id, date)
    const scene = map || f.rolling || f.distance > 700000
    const minX = Math.max(innerWidth * 0.225, innerWidth <= 1080 ? 252 : 312)
    const maxX = innerWidth - 98
    const minY = map || f.rolling ? 154 : 99
    const maxY = innerHeight - (innerHeight <= 660 ? 152 : innerHeight <= 760 ? 168 : 196)
    const field = (p: Point) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY
    const place = (m: Marker) => {
      const { key, point, name, scope, role, priority } = m
      if (active.has(key)) return
      const spot = view.project(point, map || priority)
      const off = !spot || !field(spot)
      if (off && !priority) return
      const width = Math.min(170, name.length * 7.7 + 24 + (scope ? 18 : 0))
      const angle = off ? screenDirection(f.camera, point.clone().sub(f.eye)) : 0
      const midX = (minX + maxX) / 2,
        midY = (minY + maxY) / 2
      const dx = Math.cos(angle),
        dy = Math.sin(angle)
      const len = Math.min((maxX - midX) / Math.abs(dx), (maxY - midY) / Math.abs(dy))
      const pos = off ? { x: midX + dx * len, y: midY + dy * len } : spot!
      const gap = key === 'observer' ? 24 : 14
      const side = pos.x + width + gap <= maxX ? 1 : -1
      const options: Point[] = []
      for (const delta of [0, -30, 30, -60, 60, -90, 90]) {
        for (const s of [side, -side])
          options.push({ x: pos.x + (s === 1 ? gap : -gap - width), y: pos.y + delta })
        if (delta) options.push({ x: pos.x - width / 2, y: pos.y + delta })
      }
      const free = (p: Point) =>
        field(p) &&
        p.x + width <= maxX &&
        !used.some(
          (b) => Math.abs(p.y - b.y) < 27 && p.x + width + 5 > b.x && p.x < b.x + b.width + 5,
        ) &&
        !dots.some((d) => Math.abs(d.y - p.y) < 17 && d.x >= p.x - 6 && d.x <= p.x + width + 6)
      const loc = options.find(free)
      if (!loc) {
        if (map) crowded = true
        return
      }
      if (!off && dots.some((d) => dist(d, pos) < 10)) crowded = true
      if (!off) dots.push(pos)
      used.push({ ...loc, width })
      active.add(key)
      this.actions.set(key, () => (scope || key === 'observer' ? this.expand(scope) : this.inspect(key)))
      let el = this.nodes.get(key)
      if (!el) {
        el = document.createElement('button')
        el.className = 'landmark'
        el.dataset.target = String(key)
        el.innerHTML = '<i></i><b></b><span></span>'
        el.onclick = () => this.actions.get(key)?.()
        $('markers').appendChild(el)
        this.nodes.set(key, el)
      }
      const type =
        role || (scope ? 'group' : isVisitor(key === 'observer' ? 'earth' : key) ? 'visitor' : '')
      if (el.dataset.role !== type) el.dataset.role = type
      el.style.setProperty('--tone', key === 'observer' ? '#62ebcf' : (colors[key] ?? '#d8e9ff'))
      el.classList.toggle('edge', off)
      el.classList.toggle('cluster', !!scope)
      el.style.transform = 'translate3d(' + Math.round(pos.x) + 'px,' + Math.round(pos.y) + 'px,0)'
      const i = el.children[0] as HTMLElement
      if (off) i.style.transform = 'rotate(' + angle + 'rad)'
      else if (key === 'observer' && observer) {
        const ray = observer.camera.getWorldDirection(point.clone())
        const direction = screenDirection(f.camera, ray)
        i.style.transform = 'rotate(' + direction + 'rad)'
        i.style.setProperty('--cone', observer.camera.fov + 'deg')
      } else i.style.transform = ''
      const span = el.children[2] as HTMLElement
      if (span.textContent !== name) {
        span.textContent = name
        el.title = scope ? 'Раскрыть группу · ' + name : name
      }
      const x = loc.x - pos.x,
        y = loc.y - pos.y
      span.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y - 13) + 'px)'
      const line = el.children[1] as HTMLElement
      const endX = Math.max(x, Math.min(x + width, 0))
      line.style.width = Math.max(0, Math.hypot(endX, y) - 5) + 'px'
      line.style.transform = 'rotate(' + Math.atan2(y, endX) + 'rad)'
      line.hidden = off || Math.abs(y) < 1
    }
    const add = (id: Target, role?: string, priority = false, scope?: Overview, suffix = '') => {
      if (isOverview(id)) return
      const point = at(id)
      if (point) place({ key: id, name: label(view, id) + suffix, point, role, scope, priority })
    }
    if (observer)
      place({ key: 'observer', name: 'Вы здесь', point: observer.eye, role: 'observer', priority: true })
    if (map || pointer || f.rolling || pins.has(selected)) add(selected, 'target', true)
    if (f.rolling && !map && f.focus !== selected) add(f.focus, 'target', true)
    if (departure !== undefined && !map) add(departure, 'origin', true)
    for (const id of pins) add(id, 'pinned', true)

    const apart = (a: Target, b: Target, px: number) => {
      const p = at(a),
        q = at(b)
      const s = p && view.project(p, true),
        t = q && view.project(q, true)
      return !s || !t || dist(s, t) > px
    }
    const visible = (id: Target) => id !== f.focus || scene || typeof id === 'number' || isVisitor(id)
    const local = observer && (f.focus === 'lunar' || f.focus === 'jovian')
    if (scene && !view.station.group.visible) {
      const lunar = apart('earth', 'moon', 18)
      const jovian = apart('jupiter', 'callisto', 24)
      const inner = apart('sun', 'earth', 14) || apart('sun', 'mars', 18)
      if (isJovian(f.focus) || isJovian(selected)) {
        if (jovian) for (const id of galilean) add(id)
        if (visible('jupiter'))
          add('jupiter', undefined, false, jovian ? undefined : 'jovian', jovian ? '' : ' +4')
      }
      if (lunar && visible('moon')) add('moon')
      if (inner && visible('earth'))
        add('earth', undefined, false, lunar ? undefined : 'lunar', lunar ? '' : ' +1')
      if (!local && visible('sun'))
        add('sun', undefined, false, inner ? undefined : 'inner', inner ? '' : ' +4')
      if (jovian) for (const id of galilean) add(id)
      for (const id of view.markers.keys()) if (isVisitor(id)) add(id)
      for (const id of majorIds) {
        if (!inner && ['mercury', 'venus', 'earth', 'mars'].includes(id)) continue
        if (visible(id))
          add(
            id,
            undefined,
            false,
            id === 'jupiter' && !jovian ? 'jovian' : undefined,
            id === 'jupiter' && !jovian ? ' +4' : '',
          )
      }
    } else if (!view.station.group.visible) {
      if (visible(selected)) add(selected)
      if (isJovian(f.focus)) for (const id of ['jupiter', ...galilean] as const) if (visible(id)) add(id)
      if (f.focus === 'moon') add('earth')
      if (f.focus === 'earth' || typeof f.focus === 'number') add('moon')
      if (visible('sun')) add('sun')
    }
    if (
      !view.station.group.visible &&
      f.eye.length() < 2e6 &&
      (f.focus === 'earth' || f.focus === 'lunar' || typeof f.focus === 'number')
    ) {
      if (typeof f.focus === 'number') add(f.focus)
      else
        for (const id of nearby) {
          if (used.length >= 4) break
          if (id === 25544 || f.eye.length() < 1e5) add(id)
        }
    }
    for (const [key, el] of this.nodes)
      if (!active.has(key)) {
        el.remove()
        this.nodes.delete(key)
        this.actions.delete(key)
      }
    $('overlap-tip').hidden = !map || !crowded || f.rolling
  }
}
