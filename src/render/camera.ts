import { Euler, MathUtils as M, PerspectiveCamera, Vector3, Matrix4, Quaternion } from 'three'
import { angles, EARTH } from './coordinates'
import {
  AU,
  isOverview,
  isPlanet,
  isVisitor,
  isSky,
  isMap,
  isDeep,
  overviews,
  type Target,
  type StarId,
} from '../engine/destinations'
import { visitors } from '../astro/visitors'
import { planets } from '../astro/planets'
export type { Target } from '../engine/destinations'

export type FlightMode = 'orbit' | 'follow' | 'free' | 'auto'
export interface FlightPose {
  id: Target
  lon: number
  lat: number
  tilt: number
  distance: number
  fov: number
  // Optional for views saved by 0.5.1.
  mode?: FlightMode
  look?: number[]
  shift?: number
}

const up = new Vector3(0, 1, 0)
const earth = new Vector3()
const tau = 2 * Math.PI
const shortest = (v: number) => M.euclideanModulo(v + Math.PI, tau) - Math.PI
const logMix = (a: number, b: number, t: number) => Math.exp(M.lerp(Math.log(a), Math.log(b), t))
export const FAR = 2e13

// Local +Z points from the orbit center to the eye. A separate quaternion
// rotates the gaze without moving the observer or changing the orbit frame.
function orbit(lon: number, lat: number, roll: number) {
  return new Quaternion().setFromEuler(new Euler(-lat, lon + Math.PI / 2, roll, 'YXZ'))
}

function localFrame(id: Target, center: Vector3, frame: Quaternion) {
  if (typeof id !== 'number' || center.lengthSq() === 0) return frame
  const normal = center.clone().normalize()
  const east = up.clone().cross(normal)
  if (east.lengthSq() < 1e-14) east.set(0, 0, -1)
  east.normalize()
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(east, normal, east.clone().cross(normal)),
  )
}

// Share time between departure and approach in proportion to the number
// of octaves crossed. This also handles a start only metres from the ISS.
export function flightSample(a: number, b: number, length: number, t: number) {
  const high = Math.max(a, b, length * 1.72)
  const climb = 2 + Math.log(high / a)
  const descent = 2 + Math.log(high / b)
  const peak = climb / (climb + descent)
  const travel = M.smootherstep(t, peak * 0.56, 1 - (1 - peak) * 0.56)
  const distance =
    t < peak ? logMix(a, high, M.smootherstep(t, 0, peak)) : logMix(high, b, M.smootherstep(t, peak, 1))
  return { travel, distance }
}

export class Flight {
  camera = new PerspectiveCamera(38, 1, 1, FAR)
  eye = new Vector3()
  center = new Vector3()
  focus: Target = 'earth'
  tempo = 1
  reducedMotion = false
  framed = true
  inertial = new Quaternion()
  obstacles: { center: Vector3; radius: number }[] = []
  private bearing = 0
  private pitch = 0
  private lon = 0
  private lat = 0
  private roll = 0
  private tilt = 0
  private radius = EARTH
  private dist = 26000
  private wanted = 26000
  private shift = 0.075
  private transit = 0
  private duration = 1
  private approachRange = 0
  private restoring = false
  private frameQ = new Quaternion()
  private radial = new Quaternion()
  private fromQ = new Quaternion()
  private departure = new Vector3()
  private origin?: Target
  private target = new Vector3()
  private initialDistance = 0
  private solarFov = 38
  private skyFov = 24
  private centered = false
  private control: FlightMode = 'orbit'
  private held = false
  private look = new Quaternion()
  private lookGoal = new Quaternion()
  private freeEye = new Vector3()
  private freeBasis = new Quaternion()
  private velocity = new Vector3()
  private sampleFrame = new Quaternion()
  private motion = new Vector3()
  private carry = new Vector3()
  private brakeTime = 0
  private wheel = 0
  constructor(sun: Vector3) {
    this.home(sun)
    this.bearing = this.lon
    this.pitch = this.lat
    this.roll = this.tilt
    this.dist = this.wanted
    this.radial.copy(orbit(this.lon, this.lat, this.tilt))
    this.eye.set(0, 0, this.dist).applyQuaternion(this.radial)
  }
  // An overview may move while the original observer keeps tracking its
  // body. Share ephemerides, but keep both cameras and their motion separate.
  fork(): Flight {
    const copy = Object.assign(new Flight(up), this)
    for (const [key, value] of Object.entries(this)) {
      if (
        key !== 'inertial' &&
        (value instanceof Vector3 || value instanceof Quaternion || value instanceof PerspectiveCamera)
      )
        Object.assign(copy, { [key]: value.clone() })
    }
    return copy
  }
  home(sun: Vector3) {
    const light = angles(sun)
    this.lon = light.lon - 1.14
    this.lat = 0.3
    this.tilt = -0.79
    this.auto = false
    this.frame()
  }
  fit(radiusKm: number) {
    this.framed = false
    const fov = Math.tan((this.camera.fov * Math.PI) / 360)
    this.wanted = Math.max(
      this.radius + 10,
      radiusKm / Math.sin(Math.atan(fov * Math.min(0.875, (innerWidth / innerHeight) * 0.47))),
    )
  }
  frame() {
    if (isSky(this.focus)) return
    const ratio = Math.max(
      0.18,
      Math.min(0.735, 1 - 221 / innerHeight, (innerWidth / innerHeight) * 0.5),
    )
    const fov = Math.tan((this.camera.fov * Math.PI) / 360)
    const target = this.focus
    if (isMap(target)) {
      this.wanted = (target === 'web' ? 223e6 : 18e6) / (fov * Math.min(1, innerWidth / innerHeight))
    } else if (isOverview(target)) {
      this.fit(overviews[target].radius)
    } else if (isVisitor(target)) {
      const mission = visitors[target].type === 'mission'
      this.wanted = AU * (mission ? 25 : 2.4)
    } else if (target === 'saturn') {
      const width = Math.min(1.09, (innerWidth / innerHeight) * 0.616, ratio * 1.54)
      this.wanted = 136780 / Math.sin(Math.atan(width * fov))
    } else {
      this.wanted = this.radius ? this.radius / Math.sin(Math.atan(ratio * fov)) : 4300
    }
    this.framed = true
  }
  move(
    id: Target,
    center: Vector3,
    radius: number,
    sun: Vector3,
    frame = new Quaternion(),
    instant = false,
    compose = false,
  ) {
    const previous = this.focus
    const independent = this.rolling || this.control === 'free'
    // Capture the incoming tangent before changing the reference body.
    // Motion is measured in inertial km per wall-clock second. Keeping
    // the offset on the route clock makes pause and tempo changes continuous.
    const blend =
      !instant &&
      !this.held &&
      !this.reducedMotion &&
      !isSky(previous) &&
      !isMap(previous) &&
      !isMap(id) &&
      this.motion.lengthSq() > 1e-12
    this.brakeTime = blend ? Math.min(0.32, (0.4 * this.clearance(this.eye)) / this.motion.length()) : 0
    this.carry.copy(this.motion).multiplyScalar(this.brakeTime)
    this.brakeTime *= this.tempo
    if (isSky(previous)) this.camera.fov = this.solarFov
    if (this.control === 'free') this.setMode('follow')
    const basis = localFrame(id, center, frame)
    // Resolve the departure in the new frame without changing the displayed
    // eye, roll or view. Redirects can begin between any two moving bodies.
    this.fromQ.copy(basis).invert().multiply(this.radial)
    this.origin = !independent && !isSky(previous) ? previous : undefined
    this.departure.copy(this.center)
    const length = this.departure.distanceTo(center)
    if (this.origin === undefined) this.departure.applyQuaternion(this.inertial.clone().invert())
    this.initialDistance = this.dist
    this.focus = id
    this.radius = radius
    this.target.copy(center)
    this.frameQ.copy(basis)
    this.held = false
    this.restoring = false
    this.control = 'orbit'
    this.lookGoal.identity()
    this.velocity.setScalar(0)
    this.wheel = 0
    this.frame()
    if (
      compose ||
      instant ||
      isMap(previous) ||
      isSky(previous) ||
      isMap(id) ||
      isOverview(id) ||
      isVisitor(id)
    ) {
      this.compose(id, center, sun, basis)
    } else {
      const initial = new Euler().setFromQuaternion(this.fromQ, 'YXZ')
      this.lon = initial.y - Math.PI / 2
      this.lat = -initial.x
      this.tilt = initial.z
    }
    if (typeof id === 'number') this.lat = Math.max(this.lat, this.minPitch(center, this.wanted))
    const extent = Math.max(length, this.dist, this.wanted)
    this.approachRange =
      extent > 2e7 && (id === 'moon' || (isPlanet(id) && planets[id].parent === 'jupiter'))
        ? id === 'moon'
          ? 1.8e6
          : 8e6
        : 0
    this.duration = M.clamp(1.1 + 0.25 * Math.log10(extent / 10000), 1.15, 2.55)
    if (this.approachRange) this.duration += 1.45
    this.transit = instant ? 0 : 1
    if (instant) {
      this.center.copy(center)
      this.look.identity()
      this.snap()
    }
  }
  private compose(id: Target, center: Vector3, sun: Vector3, frame: Quaternion) {
    this.tilt = 0
    if (id === 'earth') this.home(sun)
    else if (isMap(id)) {
      this.lon = id === 'web' ? 0.3 : this.bearing
      this.lat = id === 'web' ? 0.59 : this.pitch
    } else if (typeof id === 'number') {
      this.lon = -0.46
      this.lat = 0.83
    } else if (isOverview(id) || isVisitor(id)) {
      this.lon = id === 'reach' ? -2.9 : -1.24
      this.lat = isVisitor(id) ? 0.99 : id === 'reach' ? 0.48 : 0.68
    } else if (isPlanet(id)) {
      const light = angles(sun.clone().sub(center).applyQuaternion(frame.clone().invert()))
      this.lon = light.lon + (id === 'saturn' ? 0.92 : 0.78)
      this.lat =
        id === 'saturn' ? Math.sign(light.lat || 1) * 0.39 : M.clamp(light.lat - 0.12, -1.2, 1.2)
      this.tilt = id === 'saturn' ? 0.33 : id === 'uranus' ? 0.71 : -0.15
    } else {
      const d = angles(
        (id === 'moon' ? sun.clone().sub(center) : center.clone()).applyQuaternion(
          frame.clone().invert(),
        ),
      )
      this.lon = d.lon + (id === 'moon' ? 0.5 : 0)
      this.lat = d.lat
    }
  }
  private snap(includeGaze = true) {
    this.bearing = this.lon
    this.pitch = this.lat
    this.roll = this.tilt
    this.dist = this.wanted
    this.radial.copy(this.frameQ).multiply(orbit(this.lon, this.lat, this.tilt))
    this.eye.set(0, 0, this.dist).applyQuaternion(this.radial).add(this.center)
    if (includeGaze) this.look.copy(this.lookGoal)
    if (this.control === 'free') this.anchorFree()
  }
  // The atlas uses an inertial pointing direction. Distance is only a
  // camera baseline for the subsequent return to the Solar System.
  aim(
    id: StarId | import('../astro/deep').DeepId,
    ray: Vector3,
    frame: Quaternion,
    fov?: number,
    instant = false,
  ) {
    if (!isSky(this.focus)) {
      this.solarFov = this.camera.fov
      const current = this.camera.getWorldDirection(new Vector3()).negate()
      const from = angles(current.applyQuaternion(frame.clone().invert()))
      this.bearing = from.lon
      this.pitch = from.lat
      this.skyFov = 24
    }
    if (isDeep(this.focus) && !isDeep(id)) this.skyFov = Math.max(0.4, this.skyFov)
    this.focus = id
    this.transit = this.tilt = 0
    this.control = 'orbit'
    this.look.identity()
    this.lookGoal.identity()
    this.held = this.framed = false
    this.centered = true
    this.dist = this.wanted = 1e6
    if (fov !== undefined) this.skyFov = M.clamp(fov, isDeep(id) ? 0.01 : 0.4, 90)
    this.trackStar(ray)
    if (instant) {
      this.camera.fov = this.skyFov
      this.frameQ.copy(frame)
      this.snap()
    }
  }
  trackStar(ray: Vector3) {
    if (this.auto) this.centered = false
    if (!this.centered) return
    const target = angles(ray.clone().negate())
    this.lon = target.lon
    this.lat = target.lat
  }
  setFov(fov: number) {
    this.framed = false
    if (isSky(this.focus)) this.skyFov = M.clamp(fov, isDeep(this.focus) ? 0.01 : 0.4, 90)
    else this.camera.fov = fov
  }
  get mode() {
    return this.control
  }
  get auto() {
    return this.control === 'auto'
  }
  set auto(value: boolean) {
    if (value) this.setMode('auto')
    else if (this.auto) this.control = 'orbit'
  }
  get paused() {
    return this.held
  }
  set paused(value: boolean) {
    if (this.held === value) return
    this.held = value
    if (value) this.lookGoal.copy(this.look)
    if (!value && this.rolling) this.lookGoal.identity()
  }
  get progress() {
    return 1 - this.transit
  }
  private anchorFree() {
    const inverse = this.inertial.clone().invert()
    this.freeEye.copy(this.eye).applyQuaternion(inverse)
    this.freeBasis.copy(inverse).multiply(this.radial)
  }
  setMode(mode: FlightMode) {
    if ((mode === 'free' || mode === 'follow') && (isSky(this.focus) || isMap(this.focus))) return
    if (this.control === 'free' || (this.rolling && (mode === 'follow' || mode === 'free'))) {
      const p = this.relativePose()
      this.transit = 0
      this.center.copy(this.target)
      this.lon = p.lon
      this.lat = p.lat
      this.tilt = p.tilt
      this.wanted = p.distance
      this.lookGoal.fromArray(p.look)
      this.snap()
    }
    this.velocity.setScalar(0)
    this.wheel = 0
    this.control = mode
    this.held = false
    if (mode === 'free') {
      this.anchorFree()
      this.framed = false
    } else if (mode === 'follow') {
      this.lon = this.bearing
      this.lat = this.pitch
      this.tilt = this.roll
      this.wanted = this.dist
    } else {
      this.lookGoal.identity()
    }
  }
  lookAt(point: Vector3) {
    if (isSky(this.focus) || isMap(this.focus) || point.distanceToSquared(this.eye) < 1e-12) return
    if (this.rolling) this.paused = true
    else if (this.control !== 'free') this.setMode('follow')
    this.velocity.setScalar(0)
    this.wheel = 0
    const ray = point.clone().sub(this.eye).normalize().applyQuaternion(this.radial.clone().invert())
    this.lookGoal.setFromUnitVectors(new Vector3(0, 0, -1), ray)
  }
  translate(right: number, rise: number, forward: number, dt: number) {
    if (this.control !== 'free') return
    const input = new Vector3(right, rise, -forward).clampLength(0, 1)
    this.velocity.lerp(input, this.reducedMotion ? 1 : 1 - Math.exp(-dt * 11))
    if (this.velocity.lengthSq() < 1e-8) this.velocity.setScalar(0)
  }
  // Put the observer in the requested system plane while keeping its
  // projected azimuth. Express the new view in the current body frame.
  align(plane: Quaternion) {
    if (isSky(this.focus) || isMap(this.focus)) return
    this.setMode('orbit')
    const normal = up.clone().applyQuaternion(plane)
    const axial = this.eye.clone().sub(this.center).normalize().projectOnPlane(normal)
    if (axial.lengthSq() < 1e-12) axial.set(1, 0, 0).applyQuaternion(plane)
    this.orientAlong(axial, normal)
  }
  orientAlong(axial: Vector3, normal: Vector3) {
    const target = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(axial, earth, normal))
    const local = new Euler().setFromQuaternion(this.frameQ.clone().invert().multiply(target), 'YXZ')
    this.lon = local.y - Math.PI / 2
    this.lat = -local.x
    this.tilt = this.roll + shortest(local.z - this.roll)
  }
  orient(view: 'top' | 'side' | 'light', sun?: Vector3) {
    if (isSky(this.focus)) return
    this.setMode('orbit')
    if (view === 'light') {
      if (!sun || sun.equals(this.target)) return
      const source = angles(sun.clone().sub(this.target).applyQuaternion(this.frameQ.clone().invert()))
      this.lon = source.lon
      this.lat = source.lat
    } else {
      this.lat = view === 'top' ? Math.PI / 2 : 0
      this.level()
    }
  }
  spin(x: number, y: number) {
    this.auto = false
    this.centered = false
    const sky = isSky(this.focus)
    // The temporary overview has no transport controls. Dragging it can
    // change the final angle while the overview is still opening.
    if (this.rolling && !isMap(this.focus) && !isOverview(this.focus)) this.paused = true
    if (this.held || this.control === 'free' || this.control === 'follow') {
      const scale = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / innerHeight
      this.lookGoal
        .multiply(new Quaternion().setFromEuler(new Euler(scale * y, scale * x, 0, 'YXZ')))
        .normalize()
      return
    }
    const a = Math.cos(this.roll),
      b = Math.sin(this.roll)
    const scale = (sky ? -2 * Math.tan((this.camera.fov * Math.PI) / 360) : 3) / innerHeight
    const pole = sky ? Math.max(0.02, Math.cos(this.pitch)) : 1
    this.lon -= (scale * (a * x + b * y)) / pole
    const bound = sky ? Math.PI / 2 - 1e-6 : Math.PI / 2
    this.lat = M.clamp(this.lat + scale * (a * y - b * x), -bound, bound)
  }
  approach(near: boolean) {
    this.setMode('orbit')
    this.framed = false
    this.wanted = near ? 0.285 : 4300
    this.lat = near ? 0.49 : 0.83
    this.lon = near ? -0.52 : -0.46
    this.tilt = 0
  }
  get close() {
    return this.focus === 25544 && this.wanted < 10
  }
  zoom(amount: number) {
    this.framed = false
    if (isSky(this.focus)) {
      this.setFov(this.skyFov * Math.exp(amount))
      return
    }
    if (this.rolling && !isMap(this.focus) && !isOverview(this.focus)) this.setMode('free')
    if (this.control === 'free') {
      this.wheel = M.clamp((this.wheel * amount < 0 ? 0 : this.wheel) + amount, -6, 6)
      return
    }
    const min = isMap(this.focus)
      ? 250000
      : isVisitor(this.focus)
        ? 2000000
        : this.focus === 25544
          ? 0.13
          : this.radius + Math.max(20, this.radius * 0.026)
    // A direction change cancels pending zoom immediately, even after a
    // large trackpad gesture. Integrate altitude instead of center distance.
    if (!this.rolling && amount * (this.wanted - this.dist) < 0) this.wanted = this.dist
    this.wanted = M.clamp(
      this.radius + (this.wanted - this.radius) * Math.exp(amount),
      min,
      isMap(this.focus) ? 3e9 : 4e11,
    )
  }
  // The spatial atlas drives range and pivot together. Reuse spin, surface
  // protection and projection without applying a second zoom filter.
  orbitAt(distance: number, center: Vector3, frame: Quaternion, dt: number) {
    this.framed = false
    this.shift = 0
    this.dist = this.wanted = distance
    this.update(dt, center, true, frame)
  }
  get distance() {
    return this.dist
  }
  get rolling() {
    return this.transit > 0
  }
  get departing() {
    return this.rolling ? this.origin : undefined
  }
  private relativePose() {
    const local = this.frameQ.clone().invert()
    const offset = this.eye.clone().sub(this.target).applyQuaternion(local)
    const { lon, lat } = offset.lengthSq() ? angles(offset) : { lon: this.bearing, lat: this.pitch }
    const tilt = this.roll
    const look = orbit(lon, lat, tilt).invert().multiply(local).multiply(this.radial).multiply(this.look)
    return { lon, lat, tilt, distance: Math.max(0.001, offset.length()), look: look.toArray() }
  }
  pose(): FlightPose {
    const current =
      this.rolling || this.control === 'free'
        ? this.relativePose()
        : {
            lon: this.bearing,
            lat: this.pitch,
            tilt: this.roll,
            distance: this.dist,
            look: this.look.toArray(),
          }
    return {
      id: this.focus,
      ...current,
      fov: this.camera.fov,
      mode: this.rolling ? 'follow' : this.control,
      shift: this.shift,
    }
  }
  restore(p: FlightPose) {
    this.restoring = this.rolling
    this.control = p.mode ?? 'orbit'
    this.held = this.framed = this.centered = false
    this.lon = p.lon
    this.lat = p.lat
    this.tilt = p.tilt
    this.setFov(p.fov)
    this.camera.fov = p.fov
    this.wanted = p.distance
    this.lookGoal.fromArray(p.look ?? [0, 0, 0, 1])
    if (p.shift !== undefined) this.shift = p.shift
    if (!this.rolling) this.snap()
  }
  frameEclipseOrPhase(moon: Vector3, sun: Vector3) {
    if (this.focus !== 'earth' && this.focus !== 'moon') return
    // Lunar phases are viewed from Earth's side. For a solar eclipse, look
    // toward the footprint of the Moon's shadow, even at a grazing maximum.
    let offset = moon.clone().negate()
    if (this.focus === 'earth') {
      const axis = moon.clone().sub(sun).normalize()
      const closest = moon.clone().addScaledVector(axis, -moon.dot(axis))
      offset = closest.addScaledVector(axis, -Math.sqrt(Math.max(0, EARTH ** 2 - closest.lengthSq())))
    }
    const a = angles(offset)
    this.lon = a.lon
    this.lat = a.lat
    this.tilt = 0
    this.setMode('orbit')
    this.frame()
  }
  level() {
    this.tilt = 0
  }
  private minPitch(center: Vector3, distance: number) {
    return -Math.asin(Math.min(0.996, Math.max(0, center.length() - EARTH - 10) / distance))
  }
  private transitStep(dt: number, center: Vector3, origin?: Vector3) {
    if (!this.held && dt > 0)
      this.transit = this.reducedMotion
        ? 0
        : Math.max(0, this.transit - (dt * this.tempo) / this.duration)
    const start =
      origin ??
      (this.origin === undefined
        ? this.departure.clone().applyQuaternion(this.inertial)
        : this.departure)
    // Slow down near the moon system so the parent and nearby orbits fit in
    // the same view before closing the remaining distance to the surface.
    const arrival = this.approachRange ? 0.64 : 1
    const t = Math.min(1, this.progress / arrival)
    const { travel, distance } = flightSample(
      this.initialDistance,
      this.approachRange || this.wanted,
      start.distanceTo(center),
      t,
    )
    this.center.lerpVectors(start, center, travel)
    if (this.brakeTime > 0) {
      // Integrate a cubic brake. Keep the final offset at departure until
      // the pivot moves toward the target, avoiding a backward recoil.
      // Total drift is bounded by 10% of the initial surface clearance.
      const u = Math.min(1, (this.progress * this.duration) / this.brakeTime)
      const drift = (1 - (1 - u) ** 4) * 0.25 * (1 - travel)
      this.center.addScaledVector(this.carry.clone().applyQuaternion(this.inertial), drift)
    }
    this.dist =
      this.progress > arrival
        ? logMix(this.approachRange, this.wanted, M.smootherstep(this.progress, arrival, 1))
        : distance
    const goal = orbit(this.lon, this.lat, this.tilt)
    if (this.approachRange) {
      const bank = M.smootherstep(t, 0.45, 1) * (1 - M.smootherstep(this.progress, arrival, 0.93))
      goal.slerp(orbit(this.lon, Math.sign(this.lat || 1) * 0.78, this.tilt), bank)
    }
    this.radial.copy(this.frameQ).multiply(this.fromQ.clone().slerp(goal, travel))
    if (!this.rolling) this.snap(this.reducedMotion || this.restoring)
  }
  private clearance(point: Vector3) {
    let altitude = point.length() - EARTH
    for (const body of this.obstacles)
      altitude = Math.min(altitude, point.distanceTo(body.center) - body.radius)
    if (typeof this.focus === 'number') altitude = Math.min(altitude, point.distanceTo(this.target))
    return Math.max(0.01, altitude)
  }
  private freeStep(dt: number) {
    this.eye.copy(this.freeEye).applyQuaternion(this.inertial)
    this.radial.copy(this.inertial).multiply(this.freeBasis)
    const wheel = this.wheel * (1 - Math.exp(-dt * 10))
    this.wheel -= wheel
    const movement = this.velocity.clone().multiplyScalar(dt * 2.2 * this.tempo)
    movement.z += wheel
    // A step shorter than the nearest surface distance cannot tunnel through
    // a planet, even on a slow frame or when crossing an unselected body.
    const altitude = this.clearance(this.eye)
    movement.clampLength(0, 0.6).multiplyScalar(Math.min(altitude, 1e11))
    this.eye.add(movement.applyQuaternion(this.look).applyQuaternion(this.radial))
  }
  private protect(free: boolean) {
    const offset = new Vector3()
    const axis = new Vector3(0, 0, 1).applyQuaternion(this.radial)
    const avoid = (center: Vector3, radius: number) => {
      // Bend a radial zoom around intervening bodies. The same offset is
      // applied in both directions and never changes the gaze.
      if (!free) {
        offset.subVectors(this.center, center)
        const depth = -offset.dot(axis)
        const along = Math.abs(this.dist - depth)
        const span = Math.max(3 * radius, 0.5 * depth)
        if (depth > 2 * radius && along < span) {
          offset.addScaledVector(axis, depth)
          const miss = offset.length()
          if (miss < radius) {
            if (miss < 1e-8 * radius) offset.copy(up).applyQuaternion(this.radial)
            const weight = 1 - M.smootherstep(along, Math.max(radius, depth * 0.2), span)
            this.eye.add(offset.setLength((radius - miss) * weight))
          }
        }
      }
      offset.subVectors(this.eye, center)
      if (offset.lengthSq() >= radius ** 2) return
      if (!offset.lengthSq()) offset.copy(axis)
      this.eye.copy(center).add(offset.setLength(radius))
    }
    avoid(earth, EARTH + 10)
    for (const body of this.obstacles) avoid(body.center, body.radius + 10)
    if (this.focus === 25544) avoid(this.target, 0.13)
  }
  update(dt: number, center: Vector3, clean: boolean, frame = new Quaternion(), origin?: Vector3) {
    const ease = this.reducedMotion && dt > 0 ? 1 : 1 - Math.exp(-dt * 9)
    const sky = isSky(this.focus)
    const independent = this.rolling || this.control === 'free'
    const sample = dt > 0 && !this.held && !sky && !isMap(this.focus)
    // For anchored views, subtract the motion of the body and its axes.
    // The departure point already follows them during the next flight.
    const before = !sample
      ? undefined
      : independent
        ? this.eye.clone().applyQuaternion(this.sampleFrame.clone().invert())
        : this.eye.clone().sub(this.center).applyQuaternion(this.frameQ.clone().invert())
    if (sky) this.camera.fov = logMix(this.camera.fov, this.skyFov, ease)
    this.frameQ.copy(localFrame(this.focus, center, frame))
    this.target.copy(center)
    this.look.slerp(this.lookGoal, ease)
    if (this.rolling) {
      this.transitStep(dt, center, origin)
    } else {
      this.center.copy(center)
      if (this.control !== 'free') {
        if (this.auto && !this.reducedMotion && !this.held)
          this.lon += dt * 0.039 * (sky ? this.camera.fov / 38 : 1)
        if (!this.held) {
          const delta = Math.log(this.wanted / this.dist)
          const limit = Math.min(7 * dt, 0.18)
          this.dist =
            this.reducedMotion && dt > 0
              ? this.wanted
              : this.dist * Math.exp(M.clamp(delta * ease, -limit, limit))
          this.bearing += shortest(this.lon - this.bearing) * ease
          this.pitch = M.lerp(this.pitch, this.lat, ease)
          this.roll = M.lerp(this.roll, this.tilt, ease)
        }
        if (typeof this.focus === 'number')
          this.pitch = Math.max(this.minPitch(center, this.dist), this.pitch)
        this.radial.copy(this.frameQ).multiply(orbit(this.bearing, this.pitch, this.roll))
      }
    }
    const free = !this.rolling && this.control === 'free'
    if (free) this.freeStep(this.held ? 0 : dt)
    else this.eye.set(0, 0, this.dist).applyQuaternion(this.radial).add(this.center)
    if (!sky && !isMap(this.focus)) {
      this.protect(free)
      if (free) {
        this.dist = this.wanted = Math.max(0.001, this.eye.distanceTo(this.target))
        this.anchorFree()
      }
    }
    this.sampleFrame.copy(this.inertial)
    if (before && independent === (this.rolling || free)) {
      this.motion.copy(this.eye)
      if (!independent) {
        this.motion.sub(this.center)
        before.applyQuaternion(this.frameQ)
        this.motion.sub(before)
      }
      this.motion.applyQuaternion(this.inertial.clone().invert())
      if (independent) this.motion.sub(before)
      this.motion.divideScalar(dt)
    } else this.motion.setScalar(0)
    this.shift = M.lerp(this.shift, clean || innerWidth < 750 ? 0 : 0.076, ease)
    const c = this.camera
    c.near = Math.max(0.001, Math.min(150, this.clearance(this.eye) * 0.12, this.dist * 0.05))
    c.aspect = innerWidth / innerHeight
    c.up.copy(up).applyQuaternion(this.frameQ)
    c.quaternion.copy(this.radial).multiply(this.look)
    c.updateProjectionMatrix()
    c.projectionMatrix.elements[8] = -this.shift * 2
    c.projectionMatrix.elements[9] = -0.026
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    c.updateMatrixWorld()
  }
}
