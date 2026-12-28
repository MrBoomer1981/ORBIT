import './atlas-labels.css'
import { formatDistance, title, type Language } from '../astro/atlas-catalog'
import { skyTitle } from '../astro/sky-catalog'
import { proxima } from '../astro/star-names'
import { companion } from '../astro/systems'
import { isDeep, isStar } from '../engine/destinations'
import { screenDirection } from '../engine/navigation'
import type { Observatory } from '../render/scene'
import { radius, solar, type Anchor, type SpatialAtlas } from '../render/spatial'
import { diskPixels } from '../render/worlds'
import { PC } from '../render/nearby-points'
import { copy } from './atlas-language'

type Box = Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left'>

// Keep the marker centered on the source. Reverse the text before moving
// an important label to a directional pointer at the edge of the usable map.
function fit(x: number, y: number, width: number, occupied: Box[]) {
  if (y < 106 || y > innerHeight - 112) return
  for (const reverse of [false, true]) {
    const left = Math.round(x) - (reverse ? width - 12 : 12)
    const right = left + width
    const top = Math.round(y) - 14
    const bottom = top + 28
    if (left < 16 || right > innerWidth - 16) continue
    if (
      occupied.some(
        (b) => left < b.right + 4 && right > b.left - 4 && top < b.bottom + 2 && bottom > b.top - 2,
      )
    )
      continue
    return { left, right, top, bottom, reverse }
  }
}

function pointer(angle: number, width: number, occupied: Box[]) {
  const cx = innerWidth / 2,
    cy = innerHeight / 2
  const dx = Math.cos(angle),
    dy = Math.sin(angle)
  const edge = Math.min((cx - 30) / Math.abs(dx), (cy - 114) / Math.abs(dy))
  // A side panel can obstruct the entire ray in a compact window. Offset
  // the cue laterally as needed, keeping the arrow's true bearing.
  for (const shift of [0, -34, 34, -68, 68]) {
    for (let r = edge; r > 20; r -= 16) {
      const box = fit(cx + dx * r - dy * shift, cy + dy * r + dx * shift, width, occupied)
      if (box) return box
    }
  }
}

export class AtlasLabels {
  private named: Anchor[]
  private nodes = new Map<Anchor, HTMLButtonElement>()
  private pen = document.createElement('canvas').getContext('2d')!
  private widths = new Map<string, number>()

  constructor(
    private view: Observatory,
    private atlas: SpatialAtlas,
    private container: HTMLElement,
    private onSelect: (id: Anchor) => void,
  ) {
    this.named = atlas.cloud.stars
      .filter((star) => star.name)
      .sort((a, b) => a.local.lengthSq() - b.local.lengthSq())
      .map((star) => star.id)
    this.pen.font = '600 12px "Manrope Variable", sans-serif'
    void document.fonts.ready.then(() => this.widths.clear())
  }

  private button(id: Anchor) {
    let node = this.nodes.get(id)
    if (!node) {
      node = document.createElement('button')
      node.dataset.target = id
      node.innerHTML = '<i aria-hidden="true"></i><b><span></span><small></small></b>'
      node.onclick = () => this.onSelect(id)
      this.container.append(node)
      this.nodes.set(id, node)
    }
    return node
  }

  update(
    lang: Language,
    selected: Anchor | undefined,
    pins: ReadonlySet<Anchor>,
    labels: boolean,
    sun: boolean,
    obstacles: DOMRect[],
  ) {
    const a = this.atlas,
      f = this.view.flight
    const stars = a.mix > 0.5
    const crowded = f.eye.distanceToSquared(this.view.sun) > (195 * PC) ** 2
    const priority = new Set<Anchor>()
    if (selected && (!isDeep(selected) || a.markers.has(selected))) priority.add(selected)
    if (isDeep(a.destination)) priority.add(a.destination)
    if (labels && a.systems.local && companion(a.destination)) priority.add(a.systems.local.id)
    if (sun || (stars && labels)) priority.add('sun')
    if (!selected && labels && crowded && (isStar(a.destination) || companion(a.destination)))
      priority.add(a.destination)
    for (const id of pins) priority.add(id)
    const ids = new Set(priority)
    if (labels) {
      // Keep local stellar and planetary views clear of distant directions.
      if (crowded && (f.distance > 110 * PC || isDeep(a.destination)))
        for (const id of a.markers.keys()) ids.add(id)
      if (stars && !crowded) {
        if (a.systems.local) {
          ids.add(a.systems.local.id)
          for (const p of a.systems.local.planets) ids.add(p.id)
        }
        if (isStar(a.destination)) ids.add(a.destination)
        ids.add(proxima)
        for (const id of this.named) ids.add(id)
      } else if (!stars && (f.distance > 1e5 || a.destination !== 'earth')) {
        for (const id of solar) if (this.view.markers.has(id)) ids.add(id)
      }
    }

    const occupied: Box[] = [...obstacles]
    const visible = new Set<Anchor>()
    for (const id of ids) {
      const important = priority.has(id)
      if (!important && visible.size >= 9 && !companion(id)) continue
      const planet = companion(id)
      const local = planet && a.systems.local?.id === planet.host
      const point = a.position(planet && !local ? planet.host : id)
      const distance = f.eye.distanceTo(point)
      if (
        (!important || (id === a.anchor && !selected)) &&
        diskPixels(radius(id), distance, f.camera.fov) > 55
      )
        continue
      const spot = this.view.project(point, !a.planetLight)
      if (!spot && !important) continue

      const deep = isDeep(id) && this.view.deep.lookup.get(id)
      const name = isDeep(id)
        ? this.view.deep.lookup.get(id)!.designation
        : local && (innerWidth <= 1120 || !important)
          ? planet.letter
          : title(id, lang)
      const range =
        id === 'sun'
          ? (sun ? ' · ' + formatDistance(distance, lang) : '') + (a.grouped ? '  ›' : '')
          : ''
      // Measure in an offscreen context to avoid layout reads on each frame.
      if (!this.widths.has(name)) this.widths.set(name, Math.ceil(this.pen.measureText(name).width))
      const width =
        40 + this.widths.get(name)! + (range ? Math.ceil(this.pen.measureText(range).width) : 0)
      let box = spot && fit(spot.x, spot.y, width, occupied)
      const edge = !box
      let angle = 0
      if (edge && (important || (id === proxima && spot))) {
        // The Sun and Proxima can almost coincide in the wide view. Put a
        // pointer next to the pair before attempting a viewport-edge cue.
        if (spot) {
          for (const dy of [-34, 34, -68, 68]) {
            box = fit(spot.x, spot.y + dy, width, occupied)
            if (box) {
              angle = (-Math.sign(dy) * Math.PI) / 2
              break
            }
          }
        }
        if (!box) {
          angle = screenDirection(f.camera, point.clone().sub(f.eye))
          box = pointer(angle, width, occupied)
        }
      }
      if (!box) continue
      occupied.push(box)
      visible.add(id)
      const node = this.button(id)
      if (id === 'sun') node.title = a.grouped ? copy[lang].region : name
      if (deep) node.title = skyTitle(deep, lang)
      if (local && !isDeep(id)) {
        const label = title(id, lang)
        if (node.getAttribute('aria-label') !== label) node.setAttribute('aria-label', label)
      } else if (node.hasAttribute('aria-label')) node.removeAttribute('aria-label')
      const mark = node.firstElementChild as HTMLElement
      const caption = node.lastElementChild!
      if (caption.firstElementChild!.textContent !== name) caption.firstElementChild!.textContent = name
      if (caption.lastElementChild!.textContent !== range) caption.lastElementChild!.textContent = range
      node.classList.toggle('edge', edge)
      node.classList.toggle('reverse', box.reverse)
      node.classList.toggle('primary', important || id === proxima || id === 'sun')
      node.classList.toggle('pinned', pins.has(id))
      const active = String(selected === id)
      if (node.getAttribute('aria-pressed') !== active) node.setAttribute('aria-pressed', active)
      node.style.width = width + 'px'
      node.style.transform = 'translate(' + box.left + 'px,' + box.top + 'px)'
      mark.style.transform = edge ? 'rotate(' + angle + 'rad)' : ''
    }
    for (const [id, node] of this.nodes) {
      if (visible.has(id)) continue
      node.remove()
      this.nodes.delete(id)
    }
  }
}
