import { MathUtils as M, Quaternion, Vector3 } from 'three'
import { SUN_RADIUS_KM, MOON_RADIUS_KM } from '../astro'
import type { Neighbor } from '../astro/neighborhood'
import type { DeepId } from '../astro/deep'
import { distanceLy, isSpatial } from '../astro/sky-catalog'
import { galacticToLocal, GALACTIC_TO_LOCAL } from '../astro/galactic-frame'
import { planets, type PlanetId } from '../astro/planets'
import { hosts, type ExoplanetId } from '../astro/exoplanets'
import { companion, isCompanion, systemHost } from '../astro/systems'
import { proxima } from '../astro/star-names'
import { AU, galilean, isDeep, isJovian, majorIds, isStar, type StarId } from '../engine/destinations'
import type { FlightPose } from './camera'
import { EARTH, xyz } from './coordinates'
import { equatorial } from './deep'
import { LY, PC, NearbyPoints } from './nearby-points'
import type { Observatory } from './scene'
import { SystemModels } from './system-models'
import { MilkyWay } from './milky-way'

export type Body = 'earth' | 'moon' | 'sun' | PlanetId | StarId | ExoplanetId
export type Anchor = Body | DeepId
export const solar: Exclude<Body, StarId | ExoplanetId>[] = [
  'sun',
  'earth',
  'moon',
  ...majorIds.filter((id) => id !== 'earth'),
  ...galilean,
]
export const galaxyRange = 64000 * PC
const galacticCenter = galacticToLocal(new Vector3()).multiplyScalar(PC)
export type Region = { id: Anchor; distance: number }
const earth = new Vector3()
const stellarStop = 2e7
const wideAngle = 3.2
type Route = {
  source: Anchor | Vector3
  destination: Anchor
  initial: number
  peak: number
  end: number
  climb: number
  pan: number
  descent: number
  elapsed: number
}
type Handoff = { offset: Vector3; remaining: number }
export interface SpatialSnapshot {
  anchor: Anchor
  pose: FlightPose
  route?: Route
  handoff?: Handoff
}

function duration(a: number, b: number) {
  return a === b ? 0 : 0.38 + Math.abs(Math.log(b / a)) / 4.75
}
// Constant log speed with quadratic ramps at the beginning and end.
function ease(t: number) {
  const x = M.clamp(t, 0, 1)
  return (x < 0.15 ? (x * x) / 0.3 : x > 0.85 ? 0.85 - (1 - x) ** 2 / 0.3 : x - 0.075) / 0.85
}
function range(from: number, to: number, t: number) {
  return from * Math.exp(Math.log(to / from) * ease(t))
}
export function radius(id: Anchor) {
  if (isDeep(id)) return 0
  if (isStar(id)) return (hosts[id]?.radius.value ?? 0) * SUN_RADIUS_KM
  if (isCompanion(id)) return (companion(id)?.radius?.value ?? 0) * EARTH
  if (id === 'earth') return EARTH
  if (id === 'moon') return MOON_RADIUS_KM
  if (id === 'sun') return SUN_RADIUS_KM
  return planets[id].radius
}

export class SpatialAtlas {
  readonly cloud
  readonly galaxy: MilkyWay
  readonly systems: SystemModels
  readonly nearby: Map<StarId, NearbyPoints['stars'][number]>
  readonly markers = new Map<DeepId, Vector3>()
  anchor: Anchor = 'earth'
  mix = 0
  planetLight = 1
  private distance: number
  private wanted: number
  private readonly basis: Quaternion
  private route?: Route
  private handoff?: Handoff
  private center = new Vector3()
  private readonly homeRange: number
  constructor(
    private view: Observatory,
    stars: Neighbor[],
  ) {
    this.cloud = new NearbyPoints(stars)
    this.nearby = new Map(this.cloud.stars.map((s) => [s.id, s]))
    // The catalog center can differ from the center of the image crop.
    for (const o of view.deep.objects) {
      if (isSpatial(o))
        this.markers.set(o.id, xyz(equatorial(o.ra, o.dec)).multiplyScalar(distanceLy(o.id)! * LY))
    }
    if (!this.nearby.has(proxima)) throw Error('Missing Proxima')
    view.scene.add(this.cloud.group)
    this.galaxy = new MilkyWay(view.scene, view.renderer, view.flight)
    this.systems = new SystemModels(view.scene, this.nearby)
    this.basis = view.sky.frame.clone().invert()
    const f = view.flight
    f.camera.far = 2 * galaxyRange
    f.reducedMotion =
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      localStorage.getItem('motion') === 'reduced'
    this.homeRange = this.distance = this.wanted = f.distance
  }
  paused = false
  get widening() {
    return !!this.route && this.route.end > this.route.initial
  }
  get automatic() {
    return !!this.route
  }
  get moving() {
    return !!this.route || (!!this.handoff && !this.paused) || this.distance !== this.wanted
  }
  get destination() {
    return this.route?.destination ?? this.anchor
  }
  // Keep the pivot relative to its moving body. Between anchors the route
  // phase or the residual inertial offset defines the exact center of view.
  snapshot(): SpatialSnapshot {
    return {
      anchor: this.anchor,
      pose: this.view.flight.pose(),
      route: this.route && { ...this.route },
      handoff: this.handoff && { ...this.handoff },
    }
  }
  restore(snapshot: SpatialSnapshot) {
    this.anchor = snapshot.anchor
    this.route = snapshot.route && { ...snapshot.route }
    this.handoff = snapshot.handoff && { ...snapshot.handoff }
    // Back restores the visible frame, without replaying wheel or drag
    // inertia. A flight can resume from this frame on explicit input.
    this.distance = this.wanted = snapshot.pose.distance
    this.paused = !!(this.route || this.handoff)
    this.view.flight.restore(snapshot.pose)
    this.update(0)
  }
  freeze() {
    this.restore(this.snapshot())
  }
  position(id: Anchor): Vector3 {
    if (isDeep(id))
      return this.markers.get(id)!.clone().applyQuaternion(this.view.sky.frame).add(this.view.sun)
    if (isCompanion(id)) {
      const { world, visible, offset, p } = this.systems.planets.get(id)!
      return visible
        ? world
        : offset.clone().applyQuaternion(this.view.sky.frame).add(this.position(p.host))
    }
    if (isStar(id)) return this.mix ? this.nearby.get(id)!.world : this.pivot(id, this.distance)
    return this.view.worlds.position(id)!
  }
  // Body pivots move toward the Sun only after their local orbit fits.
  // This is a function of distance, so a wheel reversal retraces it.
  private pivot(id: Anchor | Vector3, d: number): Vector3 {
    const { sun, sky } = this.view
    if (id instanceof Vector3) return id.clone().applyQuaternion(sky.frame).add(sun)
    if (isDeep(id)) return this.position(id)
    if (isStar(id)) return this.nearby.get(id)!.local.clone().applyQuaternion(sky.frame).add(sun)
    if (isCompanion(id)) {
      const { offset, p } = this.systems.planets.get(id)!
      const w = 1 - M.smootherstep(d / (p.axis.value * AU), 3.6, 9)
      return offset.clone().applyQuaternion(sky.frame).multiplyScalar(w).add(this.pivot(p.host, d))
    }
    const p = this.position(id).clone()
    if (id === 'moon') p.lerp(earth, M.smootherstep(Math.log(d), Math.log(1.6e6), Math.log(1.6e7)))
    if (isJovian(id) && id !== 'jupiter') {
      const parent = this.position('jupiter')
      const ratio = d / p.distanceTo(parent)
      p.lerp(parent, M.smootherstep(Math.log(ratio), Math.log(3), Math.log(24)))
    }
    const orbit = Math.max(1, p.distanceTo(sun))
    return p.lerp(sun, M.smootherstep(Math.log(d / orbit), Math.log(3), Math.log(24)))
  }
  private relative(point: Vector3) {
    return point.clone().sub(this.view.sun).applyQuaternion(this.view.sky.frame.clone().invert())
  }
  private minimum(id: Anchor) {
    if (isDeep(id)) return 20 * PC
    const r = radius(id)
    if (!r && isCompanion(id)) return this.framing(id)
    return r ? r * 1.07 : stellarStop
  }
  framing(id: Anchor) {
    if (isDeep(id))
      return this.markers.get(id)!.length() * Math.max(2.8, (4.4 * innerHeight) / innerWidth)
    if (isCompanion(id))
      return radius(id) * (innerWidth <= 1120 ? 7.8 : 5.5) || companion(id)!.axis.value * AU * 3.6
    const host = systemHost(id)
    if (host) return Math.max(radius(id) * 5, ...host.planets.map((p) => 5.3 * p.axis.value * AU))
    return isStar(id) ? stellarStop : id === 'earth' ? this.homeRange : radius(id) * 5
  }
  // A new route can begin mid-transfer. Keep that pivot in the inertial
  // frame until both ends fit together for the pan.
  travel(id: Anchor, end?: number) {
    if (isDeep(id) && !this.markers.has(id)) return
    this.paused = false
    const initial = this.distance
    const source = this.route || this.handoff ? this.relative(this.center) : this.anchor
    this.handoff = undefined
    const finish = end ?? this.framing(id)
    const span = this.center.distanceTo(this.pivot(id, finish))
    const peak = Math.min(galaxyRange, Math.max(initial, finish, source === id ? 0 : span * wideAngle))
    const pan = this.pivot(source, peak).distanceTo(this.pivot(id, peak)) > peak * 0.00001 ? 1.15 : 0
    this.route = {
      source,
      destination: id,
      initial,
      peak,
      end: finish,
      climb: duration(initial, peak),
      pan,
      descent: duration(peak, finish),
      elapsed: 0,
    }
  }
  // Look across the line of sight so the Sun and the marker separate
  // horizontally, even if the previous camera pointed directly at the target.
  locate(id: DeepId | StarId) {
    if (isDeep(id) && !this.markers.has(id)) return
    const right = this.view.sun.clone().sub(this.position(id)).normalize()
    const north = new Vector3(0, 0, 1)
      .applyQuaternion(GALACTIC_TO_LOCAL)
      .applyQuaternion(this.view.sky.frame)
    const axial = north.projectOnPlane(right).normalize()
    this.view.flight.orientAlong(axial, axial.clone().cross(right))
    this.travel(id, isStar(id) ? Math.max(2 * PC, this.nearby.get(id)!.local.length() * 3.2) : undefined)
  }
  home() {
    this.view.flight.home(
      this.view.sun.clone().applyQuaternion(this.view.sky.frame.clone().multiply(this.basis).invert()),
    )
    this.travel('earth')
  }
  diskView(angle: 'top' | 'side' | 'oblique') {
    const q = this.view.sky.frame.clone().multiply(GALACTIC_TO_LOCAL)
    const tilt = angle === 'side' ? Math.PI / 2 : angle === 'top' ? 0 : 0.72
    const up = new Vector3(0.5, Math.sqrt(0.75), 0)
    const direction = up.clone().multiplyScalar(-Math.sin(tilt)).setZ(Math.cos(tilt))
    up.multiplyScalar(Math.cos(tilt)).setZ(Math.sin(tilt))
    this.view.flight.orientAlong(direction.applyQuaternion(q), up.applyQuaternion(q))
  }
  zoom(amount: number) {
    if (!amount) return
    this.paused = false
    if (this.route) {
      const r = this.route
      this.anchor =
        r.elapsed < r.climb + r.pan * 0.5 && typeof r.source === 'string' ? r.source : r.destination
      // At the midpoint the pivot can lie between two stars. Dissolve the
      // residual offset rather than teleporting it to the nearest anchor.
      const offset = this.center.clone().sub(this.pivot(this.anchor, this.distance))
      if (offset.length() > 1)
        this.handoff = {
          offset: offset.applyQuaternion(this.view.sky.frame.clone().invert()),
          remaining: 1,
        }
      this.route = undefined
      this.wanted = this.distance
    }
    if (amount * (this.wanted - this.distance) < 0) this.wanted = this.distance
    this.wanted = M.clamp(this.wanted * Math.exp(amount), this.minimum(this.anchor), galaxyRange)
  }
  stop() {
    if (this.paused) this.paused = false
    else this.freeze()
  }
  private advance(dt: number) {
    const r = this.route!
    const total = r.climb + r.pan + r.descent
    if (!this.paused) r.elapsed = this.view.flight.reducedMotion ? total : r.elapsed + dt
    const t = r.elapsed
    if (t >= total) {
      this.anchor = r.destination
      this.distance = this.wanted = r.end
      this.route = undefined
      return this.pivot(this.anchor, this.distance)
    }
    if (t < r.climb) {
      this.distance = range(r.initial, r.peak, t / r.climb)
      return this.pivot(r.source, this.distance)
    }
    if (t < r.climb + r.pan) {
      this.distance = r.peak
      const w = M.smootherstep(t - r.climb, 0, r.pan)
      return this.pivot(r.source, r.peak).lerp(this.pivot(r.destination, r.peak), w)
    }
    this.distance = range(r.peak, r.end, (t - r.climb - r.pan) / r.descent)
    return this.pivot(r.destination, this.distance)
  }
  update(dt: number) {
    const { flight: f, sun, sky, pixelRatio } = this.view
    if (this.route) this.center = this.advance(dt)
    else {
      const delta = Math.log(this.wanted / this.distance)
      const step = Math.min(6 * dt, 0.16)
      this.distance =
        Math.abs(delta) < 0.0001 || f.reducedMotion
          ? this.wanted
          : this.distance * Math.exp(M.clamp(delta * (1 - Math.exp(-11 * dt)), -step, step))
      this.center = this.pivot(this.anchor, this.distance)
      if (this.handoff) {
        const h = this.handoff
        if (!this.paused) h.remaining = f.reducedMotion ? 0 : Math.max(0, h.remaining - dt * 2)
        this.center.addScaledVector(
          h.offset.clone().applyQuaternion(sky.frame),
          M.smootherstep(h.remaining, 0, 1),
        )
        if (!h.remaining) this.handoff = undefined
      }
    }
    // Protect the camera on a radial zoom through the illustrative system.
    // Compute current centers before orbitAt, while the point cloud still
    // contains the previous frame. Markers with no measured radius have no surface.
    const host = systemHost(this.destination) ?? systemHost(this.anchor)
    if (host && this.distance < 5e8) {
      const star = this.pivot(host.id, this.distance)
      f.obstacles = [...this.view.worlds.obstacles, { center: star, radius: radius(host.id) }]
      for (const planet of host.planets) {
        if (!planet.radius) continue
        const offset = this.systems.planets.get(planet.id)!.offset
        f.obstacles.push({
          center: offset.clone().applyQuaternion(sky.frame).add(star),
          radius: radius(planet.id),
        })
      }
    } else f.obstacles = this.view.worlds.obstacles
    // Keep the local pivot intact during a route or an interrupted pan.
    // Applying the Galactic shift once, after both, makes it reversible.
    const center = this.center.clone()
    // When framing a remote cluster, keep its pivot until the Sun and
    // target fit together. Use the actual offset so cuts and reversals
    // during the pan keep the same framing as a continuous route.
    const startPc = M.clamp((5 * center.distanceTo(sun)) / PC, 3500, 35000)
    const endPc = M.clamp(3 * startPc, 40000, galaxyRange / PC)
    const blend = M.smootherstep(Math.log(this.distance / PC), Math.log(startPc), Math.log(endPc))
    if (blend) center.lerp(galacticCenter.clone().applyQuaternion(sky.frame).add(sun), blend)
    f.orbitAt(this.distance, center, sky.frame.clone().multiply(this.basis), dt)
    const solarRange = f.eye.distanceTo(sun)
    // The Earth sky fades before sideways displacement is perceptible.
    this.mix = M.smootherstep(Math.log(Math.max(1, solarRange)), Math.log(1.5e10), Math.log(9e10))
    this.planetLight = 1 - M.smootherstep(solarRange, 3e10, 2.4e11)
    const target = this.systems.selected ?? this.destination
    this.cloud.update(
      f,
      sun,
      pixelRatio,
      this.mix,
      companion(target)?.host ?? (isStar(target) ? target : undefined),
    )
    this.galaxy.update(this.view.renderer, f, sun, pixelRatio)
    this.systems.update(
      f,
      this.mix > 0,
      this.view.layer.orbits && !this.view.hidden,
      pixelRatio,
      this.destination,
    )
  }
  get grouped() {
    return this.view.flight.eye.distanceToSquared(this.view.sun) > (500 * PC) ** 2
  }
  pick(x: number, y: number): Anchor | Region | undefined {
    const f = this.view.flight
    const p = new Vector3()
    let best = 12 * 12,
      result: Anchor | Region | undefined
    const check = (id: Anchor | Region, world: Vector3) => {
      p.subVectors(world, f.eye).applyMatrix4(f.camera.matrixWorldInverse)
      if (p.z >= 0) return
      p.applyMatrix4(f.camera.projectionMatrix)
      const score = (((p.x + 1) * innerWidth) / 2 - x) ** 2 + (((1 - p.y) * innerHeight) / 2 - y) ** 2
      if (score < best && !(this.planetLight && this.view.occluder(world))) {
        best = score
        result = id
      }
    }
    if (this.mix > 0.3) {
      for (const s of this.cloud.pickable) check(s.id, s.world)
      for (const g of this.cloud.groups)
        check({ id: g.id, distance: Math.min(115, 4.5 * g.radiusPc) * PC }, g.world)
    }
    for (const [id, planet] of this.systems.planets) if (planet.visible) check(id, planet.world)
    for (const id of solar) if (this.view.markers.has(id)) check(id, this.position(id))
    if (!result && this.systems.local) {
      for (const id of [this.systems.local.id, ...this.systems.local.planets.map((p) => p.id)]) {
        const center = this.position(id).clone().sub(f.eye)
        const ray = new Vector3((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight, 0.5)
          .unproject(f.camera)
          .normalize()
        if (center.dot(ray) > 0 && center.cross(ray).length() < radius(id)) return id
      }
    }
    if (!result && this.planetLight > 0) {
      const body = this.view.pick(x, y)
      if (body && solar.some((id) => id === body)) return body as Anchor
    }
    if (result === 'sun' && this.grouped) return { id: 'earth', distance: 35 * PC }
    return result
  }
}
