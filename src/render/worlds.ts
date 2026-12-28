import {
  BufferGeometry,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  MathUtils,
  Matrix4,
  Mesh,
  Quaternion,
  RepeatWrapping,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import { MOON_RADIUS_KM, SUN_RADIUS_KM, type Ephemeris } from '../astro'
import {
  planets,
  planetStates,
  orbitPath,
  eclipticAxes,
  lunarPole,
  type PlanetId,
} from '../astro/planets'
import { visitorPath, visitorState, type VisitorId } from '../astro/visitors'
import {
  galilean,
  isJovian,
  isOverview,
  isPlanet,
  isVisitor,
  majorIds,
  planetIds,
  visitorIds,
  trackIds,
  type Target,
} from '../engine/destinations'
import { basis, EARTH, POLAR, vector } from './coordinates'
import { planetVertex, planetFragment, ringFragment } from './planet-shaders'
import type { Flight } from './camera'

const airTint: Partial<Record<PlanetId, number[]>> = {
  venus: [1, 0.79, 0.43],
  mars: [0.66, 0.25, 0.108],
  jupiter: [0.59, 0.66, 0.85],
  saturn: [0.78, 0.66, 0.47],
  uranus: [0.27, 0.83, 1],
  neptune: [0.19, 0.47, 1],
}
const rings = new Vector2(69500, 141000)
const low = new SphereGeometry(1, 48, 32),
  high = new SphereGeometry(1, 256, 144)

const ecliptic = basis(eclipticAxes)
const loader = new TextureLoader()
const pathColors: Record<string, number> = {
  mercury: 0xbab5af,
  venus: 0xdbb984,
  earth: 0x78cdff,
  moon: 0xc3cfe0,
  mars: 0xe38966,
  jupiter: 0xe9b585,
  saturn: 0xd9c699,
  uranus: 0x82e0e5,
  neptune: 0x699afc,
  io: 0xe7cc82,
  europa: 0xc2dcff,
  ganymede: 0xdda58e,
  callisto: 0xa8becd,
}
// Approximate linear albedos for the interval before the local preview decodes.
const albedo: Record<PlanetId, number[]> = {
  mercury: [0.26, 0.24, 0.22],
  venus: [0.71, 0.55, 0.32],
  mars: [0.42, 0.16, 0.08],
  jupiter: [0.54, 0.41, 0.32],
  saturn: [0.62, 0.49, 0.32],
  uranus: [0.36, 0.67, 0.73],
  neptune: [0.15, 0.37, 0.6],
  io: [0.62, 0.43, 0.26],
  europa: [0.55, 0.48, 0.42],
  ganymede: [0.34, 0.27, 0.22],
  callisto: [0.19, 0.16, 0.14],
}

// The same diameter in CSS pixels drives the point, mesh and texture transitions.
export function diskPixels(radius: number, distance: number, fov: number) {
  return (radius * innerHeight) / (Math.max(1e-8, distance) * Math.tan((fov * Math.PI) / 360))
}
export const diskThreshold = 0.6
export const pointWeight = (pixels: number) => 1 - MathUtils.smoothstep(pixels, diskThreshold, 4)

// Parametric distance to the first intersection of a sight line and an
// ellipsoid. Both inputs have already been scaled into its unit-sphere frame.
function entry(offset: Vector3, ray: Vector3) {
  const norm = ray.lengthSq()
  const t = offset.dot(ray) / norm
  const chord = 1 - offset.addScaledVector(ray, -t).lengthSq()
  if (t <= 0 || chord <= 0) return Infinity
  return t - Math.sqrt(chord / norm)
}
const earthAxes = new Vector3(EARTH, POLAR, EARTH)

class World {
  position = new Vector3()
  frame = new Group()
  params = {
    axesKm: { value: new Vector3() },
    lightDir: { value: new Vector3() },
    observer: { value: new Vector3() },
    atlas: { value: null as Texture | null },
    preview: { value: null as Texture | null },
    fallback: { value: new Vector3() },
    previewMix: { value: 0 },
    detailMix: { value: 0 },
    ringMix: { value: 0 },
    profile: { value: null as Texture | null },
    extent: { value: rings },
    ringed: { value: 0 },
    airTint: { value: new Vector3() },
    air: { value: 1 },
    ambient: { value: 0.009 },
    exposure: { value: 1 },
    iceGiant: { value: 0 },
    blockers: { value: Array.from({ length: 4 }, () => new Vector4(0, 0, 0, 0)) },
    sunAngle: { value: 0 },
  }
  sphere = new Mesh(
    low,
    new ShaderMaterial({
      vertexShader: planetVertex,
      fragmentShader: planetFragment,
      uniforms: this.params,
    }),
  )
  ring?: Mesh<RingGeometry, ShaderMaterial>
  loading = false
  private previewRequested = false
  failed = false
  used = 0
  constructor(public id: PlanetId) {
    const p = planets[id]
    this.sphere.scale.set(p.radius, p.polar, p.axisB)
    this.params.axesKm.value.copy(this.sphere.scale)
    this.params.fallback.value.fromArray(albedo[id])
    this.params.airTint.value.fromArray(airTint[id] ?? [0, 0, 0])
    this.params.iceGiant.value = id === 'neptune' ? 1 : 0
    this.frame.add(this.sphere)
    this.frame.visible = false
    if (id === 'saturn') {
      const material = new ShaderMaterial({
        vertexShader: planetVertex,
        fragmentShader: ringFragment,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
        uniforms: { ...this.params, shape: this.params.axesKm, axesKm: { value: new Vector3(1, 1, 1) } },
      })
      this.ring = new Mesh(new RingGeometry(rings.x, rings.y, 512, 1).rotateX(-Math.PI / 2), material)
      this.ring.renderOrder = 1
      this.frame.add(this.ring)
    }
  }
  requestPreview() {
    if (this.previewRequested) return
    this.previewRequested = true
    void this.loadPreview('thumb/' + this.id + '.jpg', this.params.preview)
    if (this.ring) void this.loadPreview('rings.png', this.params.profile)
  }
  private async loadPreview(path: string, slot: { value: Texture | null }) {
    try {
      const tex = await loader.loadAsync(import.meta.env.BASE_URL + 'planets/' + path)
      if (slot === this.params.preview) tex.wrapS = RepeatWrapping
      slot.value = tex
    } catch {
      // Keep the shaded ellipsoid and continue requesting the main map independently.
    }
  }
  async request() {
    if (this.params.atlas.value || this.loading || this.failed) return
    this.loading = true
    const base = import.meta.env.BASE_URL + 'planets/'
    try {
      const tex = await loader.loadAsync(base + this.id + '.jpg')
      tex.wrapS = RepeatWrapping
      tex.anisotropy = 4
      this.params.atlas.value = tex
    } catch {
      this.failed = true
    } finally {
      this.loading = false
    }
  }
  release() {
    this.params.atlas.value?.dispose()
    this.params.atlas.value = null
    this.params.detailMix.value = 0
  }
  get bytes() {
    let n = 0
    for (const { value } of [this.params.atlas, this.params.profile, this.params.preview])
      if (value?.image) {
        const img = value.image as HTMLImageElement
        n += (img.width * img.height * 4 * 4) / 3
      }
    return n
  }
}
type OrbitKey = PlanetId | 'earth' | 'moon' | VisitorId
export class Worlds {
  bodies = new Map(planetIds.map((id) => [id, new World(id)] as const))
  probes = new Map<VisitorId, { position: Vector3; speed: number }>()
  private axes = new Matrix4()
  private solar = new Vector3()
  private earth = new Vector3()
  private moon = new Vector3()
  // The ephemeris updates these vectors in place, even when a temporary
  // overview camera replaces the observer's camera. Earth is at the origin.
  readonly obstacles = [
    { id: 'sun' as const, center: this.solar, radius: SUN_RADIUS_KM },
    { id: 'moon' as const, center: this.moon, radius: MOON_RADIUS_KM },
    ...Array.from(this.bodies, ([id, b]) => ({ id, center: b.position, radius: planets[id].radius })),
  ]
  private epoch = new Date()
  private eclipticQ = new Quaternion()
  private paths = new Map<OrbitKey, { line: Line<BufferGeometry, LineBasicMaterial>; epoch: number }>()
  private serial = 0
  states!: ReturnType<typeof planetStates>
  constructor(private scene: Scene) {
    for (const b of this.bodies.values()) scene.add(b.frame)
  }
  get gpuBytes() {
    let total = 0
    for (const b of this.bodies.values()) total += b.bytes
    return total
  }
  update(date: Date, eph: Ephemeris) {
    this.epoch = date
    this.solar.copy(vector(eph.sun))
    this.moon.copy(vector(eph.moon))
    this.axes.copy(basis(eph.starAxes))
    this.eclipticQ.setFromRotationMatrix(this.axes.clone().multiply(ecliptic))
    this.states = planetStates(date, eph.starAxes)
    for (const [id, b] of this.bodies) {
      b.position.copy(vector(this.states[id].position))
      b.frame.setRotationFromMatrix(basis(this.states[id].axes))
    }
    for (const id of visitorIds) {
      const state = visitorState(id, date, eph.starAxes, eph.sun)
      if (state) this.probes.set(id, { position: vector(state.position), speed: state.speed })
      else this.probes.delete(id)
    }
  }
  position(id: Target) {
    if (isPlanet(id)) return this.bodies.get(id)!.position
    if (isVisitor(id)) return this.probes.get(id)?.position
    if (id === 'jovian') return this.bodies.get('jupiter')!.position
    if (id === 'lunar' || id === 'earth') return this.earth
    if (id === 'moon') return this.moon
    if (id === 'sun' || isOverview(id)) return this.solar
  }
  occluder(eye: Vector3, p: Vector3): Target | undefined {
    const d = p.clone().sub(eye)
    if (!d.lengthSq()) return
    let nearest = 1
    let hit: Target | undefined
    const a = new Vector3(),
      ray = new Vector3()
    if (p.lengthSq() > 0) {
      const t = entry(a.copy(eye).negate().divide(earthAxes), ray.copy(d).divide(earthAxes))
      if (t < nearest) {
        nearest = t
        hit = 'earth'
      }
    }
    // Test even subpixel disks and bodies whose textures have not loaded.
    for (const { id, center, radius } of this.obstacles) {
      if (p.equals(center)) continue
      let t = entry(a.subVectors(center, eye).divideScalar(radius), ray.copy(d).divideScalar(radius))
      if (t >= nearest) continue
      if (isPlanet(id)) {
        const body = this.bodies.get(id)!
        const q = body.frame.quaternion.clone().invert()
        const axes = body.params.axesKm.value
        t = entry(
          a.subVectors(center, eye).applyQuaternion(q).divide(axes),
          ray.copy(d).applyQuaternion(q).divide(axes),
        )
      }
      if (t < nearest) {
        nearest = t
        hit = id
      }
    }
    return hit
  }
  // Body north without the daily rotation of its prime meridian.
  reference(id: Target) {
    if (id === 'lunar') {
      const north = new Vector3(0, 1, 0).applyQuaternion(this.eclipticQ)
      const pole = vector(lunarPole(this.epoch)).applyMatrix4(this.axes)
      return new Quaternion().setFromUnitVectors(north, pole).multiply(this.eclipticQ)
    }
    if (isPlanet(id) || id === 'jovian') {
      const body = this.bodies.get(id === 'jovian' ? 'jupiter' : id)!
      const pole = new Vector3(0, 1, 0).applyQuaternion(body.frame.quaternion)
      const ref = new Vector3(1, 0, 0).applyMatrix4(this.axes)
      const east = ref.cross(pole).normalize()
      const x = pole.clone().cross(east)
      return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, pole, east))
    }
    if (isVisitor(id) || isOverview(id) || id === 'sun') return this.eclipticQ
    return new Quaternion()
  }
  render(
    date: Date,
    f: Flight,
    showOrbits: boolean,
    showRings: boolean,
    air: boolean,
    exposure: number,
    dt = 1 / 60,
    atlasLight?: number,
  ) {
    this.serial++
    const cached: World[] = []
    // At most two full maps may decode at once. Rebuild the demand list each
    // frame, so fast changes of destination cannot queue a tour of every body.
    let slots = 2
    const demand: { body: World; priority: number }[] = []
    for (const [id, body] of this.bodies) {
      const projected = diskPixels(planets[id].radius, body.position.distanceTo(f.eye), f.camera.fov)
      const u = body.params
      if (body.loading) slots--
      if (id === f.focus || projected > diskThreshold) body.requestPreview()
      if (id === f.focus || projected > 18 || (u.atlas.value && projected > 8)) {
        body.used = this.serial
        if (!u.atlas.value && !body.loading && !body.failed)
          demand.push({ body, priority: id === f.focus ? Infinity : projected })
      }
      if (u.atlas.value) cached.push(body)
      body.frame.visible = projected > diskThreshold
      if (u.preview.value) u.previewMix.value = Math.min(1, u.previewMix.value + dt * 6)
      const detail = MathUtils.smoothstep(projected, 8, 24)
      if (u.atlas.value) u.detailMix.value = Math.min(detail, u.detailMix.value + dt * 4)
      if (u.profile.value) u.ringMix.value = Math.min(detail, u.ringMix.value + dt * 4)
      if (!body.frame.visible) continue
      body.sphere.geometry = projected > 96 ? high : low
      body.frame.position.subVectors(body.position, f.eye)
      const inverse = body.frame.quaternion.clone().invert()
      u.lightDir.value.subVectors(this.solar, body.position).applyQuaternion(inverse).normalize()
      u.observer.value.copy(body.frame.position).negate().applyQuaternion(inverse)
      u.sunAngle.value = SUN_RADIUS_KM / body.position.distanceTo(this.solar)
      u.air.value = Number(air)
      u.exposure.value = exposure
      if (body.ring) {
        body.ring.visible = showRings && !!u.profile.value
        u.ringed.value = Number(body.ring.visible)
      }
      if (isJovian(id)) {
        const others = id === 'jupiter' ? galilean : (['jupiter'] as const)
        for (const [i, other] of others.entries()) {
          const p = this.bodies.get(other)!.position.clone().sub(body.position).applyQuaternion(inverse)
          u.blockers.value[i].set(p.x, p.y, p.z, planets[other].radius)
        }
      }
    }
    demand.sort((a, b) => b.priority - a.priority)
    for (const { body } of demand.slice(0, Math.max(0, slots))) void body.request()
    // Keep the small previews and up to three recent full maps plus any
    // currently needed by the view. Eviction never removes a visible mesh.
    if (cached.length > 3) {
      cached.sort((a, b) => b.used - a.used)
      for (const b of cached.slice(3)) if (b.used !== this.serial && !b.loading) b.release()
    }
    this.orbits(date, f, showOrbits, atlasLight)
  }
  private orbits(date: Date, f: Flight, show: boolean, atlasLight?: number) {
    for (const { line } of this.paths.values()) line.visible = false
    if (!show || atlasLight === 0) return
    const id = f.focus
    // Express the camera footprint as a distance at the standard 38° field.
    // In free flight, distance to a previous target can be entirely unrelated
    // to the scale of the local orbits.
    const scale = Math.tan((f.camera.fov * Math.PI) / 360) / Math.tan((19 * Math.PI) / 180)
    const range = (p: Vector3) => f.eye.distanceTo(p) * scale
    const earth = range(this.earth)
    const jupiter = range(this.position('jupiter')!)
    const moon = range(this.moon)
    const satellites = Math.min(...galilean.map((key) => range(this.position(key)!)))
    const nearest = Math.min(range(this.solar), ...majorIds.map((key) => range(this.position(key)!)))
    const fade = MathUtils.smoothstep
    const lunar = fade(earth, 3e4, 1.4e5) * fade(moon, 1.4e4, 7e4) * (1 - fade(earth, 9e6, 4.5e7))
    const jovian =
      fade(jupiter, 3e5, 8e5) * fade(satellites, 3e4, 2e5) * (1 - fade(jupiter, 4.8e7, 1.9e8))
    const planetary = fade(nearest, 2.5e6, 1.2e7) * fade(jupiter, 9e6, 4e7)
    const keys: OrbitKey[] = []
    if (lunar > 0) keys.push('moon')
    if (jovian > 0) keys.push(...galilean)
    if (planetary > 0) keys.push(...majorIds)
    else if (atlasLight !== undefined) {
      // Spread ephemeris sampling across early Earth frames, before
      // the first zoom exposes all eight trajectories at once.
      const next = majorIds.find((key) => !this.paths.has(key))
      if (next) keys.push(next)
    }
    keys.push(...trackIds(id).filter((key) => this.probes.has(key)))
    for (const key of keys) {
      const local = isPlanet(key) && planets[key].parent === 'jupiter'
      const center = local ? this.position('jupiter')! : key === 'moon' ? this.earth : this.solar
      const visitor = isVisitor(key)
      const ttl = visitor ? Infinity : (local || key === 'moon' ? 2 : 30) * 86400000
      let record = this.paths.get(key)
      if (!record || Math.abs(+date - record.epoch) > ttl) {
        const path = visitor ? visitorPath(key) : orbitPath(key, date, 240)
        const geometry = new BufferGeometry().setFromPoints(path.map(vector))
        if (record) {
          record.line.geometry.dispose()
          record.line.geometry = geometry
          record.epoch = +date
        } else {
          const color = visitor ? 0xffba70 : pathColors[key]
          const line = new Line(
            geometry,
            new LineBasicMaterial({ color, transparent: true, depthWrite: false }),
          )
          record = { line, epoch: +date }
          this.scene.add(line)
          this.paths.set(key, record)
        }
      }
      const line = record.line
      line.position.subVectors(center, f.eye)
      line.setRotationFromMatrix(this.axes)
      const opacity = local ? jovian : key === 'moon' ? lunar : planetary
      line.material.opacity = visitor
        ? id === 'minor'
          ? 0.44
          : 0.95
        : opacity * (key === id ? 0.83 : 0.64)
      if (atlasLight !== undefined) {
        line.material.color.setHex(0xffffff)
        line.material.opacity *= 0.72 * atlasLight
      }
      line.visible = line.material.opacity > 0
    }
  }
}
