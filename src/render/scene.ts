import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Float32BufferAttribute,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  MathUtils,
  Mesh,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  Vector3,
  WebGLRenderer,
} from 'three'
import { ephemeris, MOON_RADIUS_KM, solarVisibility, SUN_RADIUS_KM } from '../astro'
import { satelliteOrbit, satelliteState, type Satellite } from '../science/satellites'
import { Sky, starId, starPosition, type Source } from './sky'
import type { SpatialAtlas } from './spatial'
import { DeepSky } from './deep'
import { GalaxyMap } from './web'
import { direction } from './coordinates'
import type { DeepObject } from '../astro/deep'
import { Station } from './station'
import { Assets } from './assets'
import { Flight, type Target } from './camera'
import { diskPixels, diskThreshold, pointWeight, Worlds } from './worlds'
import { planets } from '../astro/planets'
import {
  isSky,
  isDeep,
  isMap,
  isPlanet,
  isVisitor,
  isOverview,
  majorIds,
  galilean,
  trackIds,
  visitorIds,
} from '../engine/destinations'
import { basis, EARTH, POLAR, vector, xyz } from './coordinates'
import * as shader from './shaders'

function pointSet() {
  const geo = new BufferGeometry()
  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: shader.dotVertex,
    fragmentShader: shader.dotFragment,
    uniforms: { dpr: { value: 1 }, intensity: { value: 1 } },
  })
  const mesh = new Points(geo, mat)
  mesh.frustumCulled = false
  mesh.visible = false
  return mesh
}
function fill(
  points: ReturnType<typeof pointSet>,
  positions: number[],
  colors: number[],
  sizes: number[],
) {
  const g = points.geometry
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('tint', new Float32BufferAttribute(colors, 3))
  g.setAttribute('radius', new Float32BufferAttribute(sizes, 1))
  points.visible = true
}
export class Observatory {
  renderer = new WebGLRenderer({
    antialias: true,
    logarithmicDepthBuffer: true,
    powerPreference: 'high-performance',
  })
  scene = new Scene()
  assets = new Assets()
  station = new Station(this.scene)
  eph = ephemeris(new Date())
  sun = vector(this.eph.sun)
  moon = vector(this.eph.moon)
  worlds = new Worlds(this.scene)
  flight = new Flight(this.sun)
  sky = new Sky()
  deep = new DeepSky(this.sky.scene)
  web = new GalaxyMap()
  dots = pointSet()
  distant = pointSet()
  readonly markers = new Map<Target, Vector3>()
  private sample = -Infinity
  private lastTrack = 0
  private cloudMix = 0
  private nightMix = 0
  private lastSat?: number
  private data: Float64Array | null = null
  private indices: number[] = []
  filters = new Set<string>()
  count = 0
  tracked: Satellite | undefined
  satellites = new Map<number, Satellite>()
  satelliteList: Satellite[] = []
  pixelRatio = 1
  quality = 'auto'
  cinematic = false
  hidden = false
  layer = {
    clouds: true,
    city: true,
    atmosphere: true,
    stars: true,
    gaia: true,
    deep: true,
    images: true,
    guides: true,
    tracks: true,
    orbits: true,
    rings: true,
    labels: true,
    satellites: false,
  }
  parameters = {
    sunlight: { value: new Vector3() },
    lunar: { value: this.moon },
    solarPosition: { value: this.sun },
    eye: { value: this.flight.eye },
    exposure: { value: 1 },
    haze: { value: 1 },
    cloudCover: { value: 1 },
    nightLights: { value: 1 },
    moonLight: { value: 1 },
    dayMix: { value: 0 },
    moonMix: { value: 0 },
    sunMix: { value: 0 },
    dayMap: { value: null as Texture | null },
    nightMap: { value: null as Texture | null },
    sunMap: { value: null as Texture | null },
    clouds: { value: null as Texture | null },
    luna: { value: null as Texture | null },
  }
  private globe(fragmentShader: string, radius: number, detail: number, air = false) {
    const material = new ShaderMaterial({
      vertexShader: shader.objectVertex,
      fragmentShader,
      uniforms: this.parameters,
      ...(air
        ? { side: BackSide, transparent: true, blending: AdditiveBlending, depthWrite: false }
        : {}),
    })
    const obj = new Mesh(new SphereGeometry(radius, detail, detail / 2), material)
    this.scene.add(obj)
    return obj
  }
  earth = this.globe(shader.surface, EARTH, 384)
  halo = this.globe(shader.atmosphere, EARTH + 160, 256, true)
  satelliteMoon = this.globe(shader.moonSurface, MOON_RADIUS_KM, 192)
  solarDisk = this.globe(shader.sunSurface, SUN_RADIUS_KM, 160)
  past = new Line(
    new BufferGeometry(),
    new LineBasicMaterial({ color: 0x84d8ff, transparent: true, opacity: 0.73 }),
  )
  future = new Line(
    new BufferGeometry(),
    new LineDashedMaterial({
      color: 0x98dcff,
      dashSize: 105,
      gapSize: 72,
      transparent: true,
      opacity: 0.67,
    }),
  )
  constructor(container: HTMLElement) {
    this.renderer.setClearColor(0x020407)
    container.append(this.renderer.domElement)
    this.earth.scale.y = this.halo.scale.y = POLAR / EARTH
    this.scene.add(this.sky.scene, this.dots, this.distant, this.past, this.future)
    const capacity = 3 + majorIds.length + galilean.length + visitorIds.length
    fill(
      this.distant,
      new Array(capacity * 3).fill(0),
      new Array(capacity * 3).fill(1),
      new Array(capacity).fill(0),
    )
    this.worlds.update(new Date(), this.eph)
    this.dots.material.uniforms.intensity.value = 0.95
    this.resize()
    void this.assets.map('day', this.parameters.dayMap).then(async () => {
      await Promise.all([
        this.assets.map('night', this.parameters.nightMap),
        this.assets.map('moon', this.parameters.luna),
      ])
      await Promise.all([
        this.assets.map('clouds', this.parameters.clouds),
        this.assets.map('sun', this.parameters.sunMap),
      ])
    })
  }
  observe(star: Source, date: Date, field?: number) {
    this.compute(date)
    this.sky.selected = star
    if ('g' in star) this.layer.gaia = true
    else this.layer.stars = true
    const direction = vector(starPosition(star, date).direction)
    this.flight.aim(starId(star), direction, this.sky.frame, field)
  }
  observeDeep(o: DeepObject, date: Date, keepZoom: boolean) {
    this.compute(date)
    this.sky.selected = undefined
    const aim = (!keepZoom && this.layer.images && this.deep.fields.get(o.id)) || o
    const ray = direction((aim.ra * Math.PI) / 180, (aim.dec * Math.PI) / 180)
    this.flight.aim(o.id, ray, this.sky.frame, keepZoom ? undefined : this.deep.fov(o))
  }
  resize(scale?: number) {
    const target =
      this.quality === 'auto' ? (scale ?? Math.min(devicePixelRatio, 1.6)) : Number(this.quality)
    this.pixelRatio = Math.max(0.75, Math.min(target, devicePixelRatio))
    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.setSize(innerWidth, innerHeight)
    for (const p of [this.dots, this.distant]) p.material.uniforms.dpr.value = this.pixelRatio
    if (this.flight.framed) this.flight.frame()
  }
  setCatalog(list: Satellite[]) {
    this.lastSat = undefined
    this.satellites = new Map(list.map((s) => [s.id, s]))
    this.satelliteList = list
    this.data = null
    this.dots.visible = false
    this.dots.geometry.dispose()
    fill(
      this.dots,
      new Array(list.length * 3).fill(0),
      list.flatMap((s) => (s.category === 'Мусор' ? [1, 0.55, 0.3] : [0.38, 0.8, 1])),
      list.map(() => 3.4),
    )
    this.dots.geometry.setIndex(list.map((_, i) => i))
    this.count = 0
  }
  positions(data: Float64Array) {
    this.data = data
    this.indices.length = 0
    const attr = this.dots.geometry.getAttribute('position')
    for (let i = 0; i < data.length / 3; i++) {
      if (
        !Number.isFinite(data[i * 3]) ||
        (this.filters.size && !this.filters.has(this.satelliteList[i].category))
      )
        continue
      this.indices.push(i)
      attr.setXYZ(i, data[i * 3], data[i * 3 + 2], -data[i * 3 + 1])
    }
    attr.needsUpdate = true
    this.count = this.indices.length
    const index = this.dots.geometry.index!
    index.array.set(this.indices)
    index.needsUpdate = true
    this.dots.geometry.setDrawRange(0, this.count)
  }
  refilter() {
    if (this.data) this.positions(this.data)
  }
  at(id: Target, date: Date): Vector3 | undefined {
    if (isMap(id)) return this.web.at(id)
    if (isSky(id)) return
    if (id === 'earth') return new Vector3()
    if (id === 'moon') return this.moon
    if (id === 'sun') return this.sun
    if (typeof id === 'string') return this.worlds.position(id)
    const sat = this.satellites.get(id)
    const p = sat && satelliteState(sat, date)
    if (p) return xyz(p.position)
  }
  focus(id: Target, date: Date, instant = false, compose = false) {
    this.compute(date)
    const center = this.at(id, date)
    if (!center) return false
    this.sky.selected = undefined
    if (id === 25544) void this.station.load()
    this.flight.move(
      id,
      center,
      id === 'jovian'
        ? planets.jupiter.radius
        : id === 'lunar' || id === 'earth'
          ? EARTH
          : id === 'sun' || isOverview(id)
            ? SUN_RADIUS_KM
            : id === 'moon'
              ? MOON_RADIUS_KM
              : isPlanet(id)
                ? planets[id].radius
                : 0,
      this.sun,
      this.worlds.reference(id),
      instant || isMap(id) !== isMap(this.flight.focus),
      compose,
    )
    return true
  }
  occluder(p: Vector3): Target | undefined {
    return this.worlds.occluder(this.flight.eye, p)
  }
  project(p: Vector3, showOccluded = false) {
    const q = p.clone().sub(this.flight.eye).project(this.flight.camera)
    if (!(Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1 && Math.abs(q.z) <= 1)) return
    if (!showOccluded && this.occluder(p)) return
    return { x: ((q.x + 1) * innerWidth) / 2, y: ((1 - q.y) * innerHeight) / 2 }
  }
  pick(x: number, y: number): Target | undefined {
    const focus = this.flight.focus
    if (isMap(focus)) return this.web.pick(x, y, this.flight.camera)
    if (isSky(focus)) {
      const mark = this.deep.pick(x, y)
      return isDeep(focus) ? (mark ?? this.sky.pick(x, y)) : (this.sky.pick(x, y, mark ? 4 : 7) ?? mark)
    }
    let best = 8 * 8,
      id: Target | undefined
    const p = new Vector3()
    for (const [key, point] of this.markers) {
      const screen = this.project(point)
      if (!screen) continue
      const score = (screen.x - x) ** 2 + (screen.y - y) ** 2
      if (score < best) {
        best = score
        id = key
      }
    }
    if (this.dots.visible && this.data) {
      for (const i of this.indices) {
        p.set(this.data[i * 3], this.data[i * 3 + 2], -this.data[i * 3 + 1])
        const screen = this.project(p, true)
        if (!screen) continue
        const score = (screen.x - x) ** 2 + (screen.y - y) ** 2
        if (score < best && !this.occluder(p)) {
          best = score
          id = this.satelliteList[i].id
        }
      }
    }
    if (id) return id
    const dir = p
      .set((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight, 0.5)
      .unproject(this.flight.camera)
      .normalize()
    const far = dir.multiplyScalar(this.flight.camera.far).add(this.flight.eye)
    return this.occluder(far) ?? this.sky.pick(x, y, 3)
  }
  // Physical objects remain visible independently of label density.
  private distantObjects(date: Date, spatial?: SpatialAtlas) {
    const f = this.flight
    this.markers.clear()
    const keys: Target[] = [...trackIds(f.focus), 'sun', ...majorIds, 'moon', ...galilean]
    if (f.departing !== undefined && isVisitor(f.departing) && !keys.includes(f.departing))
      keys.push(f.departing)
    const satellite = typeof f.focus === 'number' ? f.focus : f.departing
    if (typeof satellite === 'number' && !this.dots.visible) keys.push(satellite)
    const g = this.distant.geometry
    const { position, tint, radius } = g.attributes
    const delta = new Vector3()
    const angle = new Vector3()
    const toEarth = f.eye.clone().negate().normalize()
    const toJupiter = this.worlds.position('jupiter')!.clone().sub(f.eye)
    const earthPixels = diskPixels(EARTH, f.eye.length(), f.camera.fov)
    const jupiterPixels = diskPixels(planets.jupiter.radius, toJupiter.length(), f.camera.fov)
    toJupiter.normalize()
    const pixelsPerRadian = diskPixels(0.5, 1, f.camera.fov)
    let n = 0
    for (const id of keys) {
      const p = this.at(id, date)
      if (!p) continue
      delta.subVectors(p, f.eye)
      const visitor = isVisitor(id)
      const artificial = typeof id === 'number'
      if ((visitor || artificial) && (this.hidden || this.cinematic)) continue
      // Collapse distant groups at conjunction without shifting a body's
      // physical position. The actual mesh, if resolved, is independent.
      const parent =
        id === 'moon' || artificial
          ? toEarth
          : isPlanet(id) && planets[id].parent === 'jupiter'
            ? toJupiter
            : undefined
      let strength = 1
      if (parent) {
        const separation = angle.copy(delta).normalize().distanceTo(parent) * pixelsPerRadian
        const parentPixels = parent === toEarth ? earthPixels : jupiterPixels
        strength = MathUtils.smoothstep(Math.max(parentPixels, separation), 1, 8)
      }
      if (spatial && id !== 'sun') strength *= spatial.planetLight
      if (!strength) continue
      this.markers.set(id, p)
      const physical = isPlanet(id)
        ? planets[id].radius
        : id === 'earth'
          ? EARTH
          : id === 'sun'
            ? SUN_RADIUS_KM
            : id === 'moon'
              ? MOON_RADIUS_KM
              : id === 25544 && this.station.group.visible
                ? 0.0545
                : 0
      const pixels = diskPixels(physical, delta.length(), f.camera.fov)
      const intensity = strength * pointWeight(pixels)
      if (intensity <= 0) continue
      position.setXYZ(n, delta.x, delta.y, delta.z)
      if (visitor) tint.setXYZ(n, 1.8, 1, 0.41)
      else if (id === 'sun') tint.setXYZ(n, 2.2 * intensity, 1.7 * intensity, 0.85 * intensity)
      else if (id === 'earth' || artificial)
        tint.setXYZ(n, 0.46 * intensity, 1.15 * intensity, 1.7 * intensity)
      else tint.setXYZ(n, 1.05 * intensity, 1.12 * intensity, 1.2 * intensity)
      radius.setX(n, visitor ? 15 : id === 'sun' ? 13 : 7)
      n++
    }
    if (n) position.needsUpdate = tint.needsUpdate = radius.needsUpdate = true
    g.setDrawRange(0, n)
    this.distant.visible = n > 0
  }
  private track(date: Date) {
    const sat = this.tracked
    this.future.visible = this.past.visible = false
    if (!sat || !this.layer.tracks || this.cinematic || this.hidden) return
    const range = this.flight.eye.length()
    if (range > 8e5) return
    const pos = satelliteState(sat, date)?.position
    if (!pos) return
    const opacity =
      (1 - MathUtils.smoothstep(range, 8e4, 8e5)) *
      MathUtils.smoothstep(xyz(pos).distanceTo(this.flight.eye), 50, 900)
    if (!opacity) return
    this.future.visible = this.past.visible = true
    this.future.material.opacity = 0.67 * opacity
    this.past.material.opacity = 0.73 * opacity
    if (this.lastSat !== sat.id || Math.abs(+date - this.lastTrack) > 1500) {
      this.lastSat = sat.id
      this.lastTrack = +date
      const { past, future } = satelliteOrbit(sat, date, 360)
      for (const [line, path] of [
        [this.past, past],
        [this.future, future],
      ] as const) {
        line.geometry.dispose()
        line.geometry = new BufferGeometry().setFromPoints(path.map(xyz))
        line.computeLineDistances()
      }
    }
    for (const line of [this.past, this.future]) {
      const v = line.geometry.getAttribute('position')
      if (!v.count) continue
      v.setXYZ(line === this.past ? v.count - 1 : 0, pos.x, pos.z, -pos.y)
      v.needsUpdate = true
    }
    this.past.position.copy(this.earth.position)
    this.future.position.copy(this.earth.position)
  }
  compute(date: Date) {
    if (+date !== this.sample) {
      this.sample = +date
      this.eph = ephemeris(date)
      this.worlds.update(date, this.eph)
      this.sun.copy(vector(this.eph.sun))
      this.moon.copy(vector(this.eph.moon))
      this.satelliteMoon.setRotationFromMatrix(basis(this.eph.moonAxes))
      this.sky.frame.setFromRotationMatrix(basis(this.eph.starAxes))
      this.parameters.sunlight.value.copy(this.sun).normalize()
      this.parameters.moonLight.value = solarVisibility(this.eph.moon, this.eph.sun)
    }
  }
  render(date: Date, dt: number, spatial?: SpatialAtlas) {
    this.compute(date)
    const f = this.flight
    const atlas = isSky(f.focus)
    this.deep.show(isDeep(f.focus) && this.layer.images ? f.focus : undefined)
    if (atlas) {
      if (this.sky.selected) f.trackStar(vector(starPosition(this.sky.selected, date).direction))
    } else if (!this.at(f.focus, date)) this.focus(isVisitor(f.focus) ? 'system' : 'earth', date)
    this.parameters.eye.value = f.eye
    f.obstacles = this.worlds.obstacles
    f.inertial = this.sky.frame
    if (spatial) spatial.update(dt)
    else
      f.update(
        dt,
        this.at(f.focus, date) ?? new Vector3(),
        this.cinematic,
        atlas ? this.sky.frame : this.worlds.reference(f.focus),
        f.departing === undefined ? undefined : this.at(f.departing, date),
      )
    const dpr = this.renderer.domElement.width / innerWidth
    if (isMap(f.focus)) {
      this.sky.stream.update(null, 0)
      this.sky.count = 0
      this.dots.visible = false
      this.markers.clear()
      this.web.update(
        f,
        dpr,
        this.parameters.exposure.value,
        this.layer.guides && !this.cinematic && !this.hidden,
      )
      this.renderer.render(this.web.scene, f.camera)
      return
    }
    const skyLight = spatial ? 1 - spatial.mix : 1
    this.sky.render(
      f.camera,
      date,
      dpr,
      this.parameters.exposure.value * skyLight,
      atlas,
      this.layer.stars && skyLight > 0,
      this.layer.gaia && skyLight > 0,
    )
    if (atlas) {
      this.markers.clear()
      this.dots.visible = false
      this.deep.update(dt, this.parameters.exposure.value)
      this.deep.project(
        this.sky,
        f.camera.fov,
        isDeep(f.focus) ? f.focus : undefined,
        this.layer.deep && !this.cinematic && !this.hidden,
      )
      this.renderer.render(this.sky.scene, f.camera)
      return
    }
    this.worlds.render(
      date,
      f,
      this.layer.orbits && !this.cinematic && !this.hidden,
      this.layer.rings,
      this.layer.atmosphere,
      this.parameters.exposure.value,
      dt,
      spatial?.planetLight,
    )
    const range = f.eye.length()
    this.earth.visible = diskPixels(EARTH, range, f.camera.fov) > diskThreshold
    this.satelliteMoon.visible =
      diskPixels(MOON_RADIUS_KM, f.eye.distanceTo(this.moon), f.camera.fov) > diskThreshold
    this.solarDisk.visible =
      diskPixels(SUN_RADIUS_KM, f.eye.distanceTo(this.sun), f.camera.fov) > diskThreshold
    this.earth.position.copy(f.eye).negate()
    this.halo.position.copy(this.earth.position)
    this.satelliteMoon.position.subVectors(this.moon, f.eye)
    this.solarDisk.position.subVectors(this.sun, f.eye)
    this.dots.position.copy(this.earth.position)
    const iss = range < 3e4 && this.at(25544, date)
    const stationDistance = iss ? iss.distanceTo(f.eye) : Infinity
    const stationPixels = diskPixels(0.0545, stationDistance, f.camera.fov)
    const alpha =
      (1 - MathUtils.smoothstep(range, 1e5, 5e5)) *
      Math.min(1, (28000 / range) ** 2) *
      (1 - MathUtils.smoothstep(stationPixels, 0.1, diskThreshold))
    this.dots.material.uniforms.intensity.value = 0.95 * alpha
    this.dots.visible =
      alpha > 0 && this.layer.satellites && this.count > 0 && !this.cinematic && !this.hidden
    const u = this.parameters
    if (u.dayMap.value) u.dayMix.value = Math.min(1, u.dayMix.value + dt * 4)
    if (u.sunMap.value) u.sunMix.value = Math.min(1, u.sunMix.value + dt * 4)
    if (u.luna.value) u.moonMix.value = Math.min(1, u.moonMix.value + dt * 4)
    u.haze.value = Number(this.layer.atmosphere)
    this.halo.visible = this.earth.visible && this.layer.atmosphere
    if (u.clouds.value) this.cloudMix = Math.min(1, this.cloudMix + dt * 4)
    if (u.nightMap.value) this.nightMix = Math.min(1, this.nightMix + dt * 4)
    u.cloudCover.value = this.layer.clouds ? this.cloudMix : 0
    u.nightLights.value = this.layer.city ? this.nightMix : 0
    const resolveStation = stationPixels > diskThreshold
    if (resolveStation && this.station.state === 'empty') void this.station.load()
    this.station.update(resolveStation ? this.satellites.get(25544) : undefined, date, f.eye, this.eph)
    this.distantObjects(date, spatial)
    this.track(date)
    this.renderer.render(this.scene, f.camera)
  }
}
