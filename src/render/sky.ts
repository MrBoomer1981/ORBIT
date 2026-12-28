import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Frustum,
  Matrix4,
  Points,
  Quaternion,
  Scene,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera,
} from 'three'
import { gaiaMotion, gaiaPosition, gaiaYears, type GaiaStar } from '../astro/gaia'
import { hygEpoch, hygPosition, loadStars, type Star } from '../astro/stars'
import { astronomicalTime } from '../astro/time'
import { GaiaStream } from '../engine/gaia'
import type { StarId } from '../engine/destinations'
import { FAR } from './camera'

// The octree uses raw equatorial XYZ. The scene uses X, Z, −Y.
const toScene = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)
const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 velocity;
attribute float magnitude;
attribute float colorIndex;
uniform float years;
uniform float dpr;
uniform float depthGain;
uniform float limitG;
uniform float exposure;
varying vec3 tint;
varying float light;
varying float diameter;
void main(){
  vec3 direction = normalize(position + velocity * years);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(direction,1.);
  #include <logdepthbuf_vertex>
  // Compress the magnitude range for an SDR display. Bright point sources
  // have a wider halo, while their central core stays a few pixels wide.
  float m = magnitude - depthGain;
  float t = clamp(colorIndex, 0., 1.);
  tint = mix(vec3(.52,.72,1.),vec3(1.,.98,.91),smoothstep(.0,.45,t));
  tint = mix(tint,vec3(1.,.51,.25),smoothstep(.45,1.,t));
  float bright = max(0., 5.5-m);
  diameter = max(2.2, 4.5-.46*(m-5.)) + 1.15*bright*bright;
  gl_PointSize = dpr * diameter;
  light = clamp(.48 * exp2(.52 * (5.-m)),.035,5.) * exposure;
  light *= smoothstep(0.,.5,limitG+.06-magnitude);
}`
const fragmentShader = /* glsl */ `
#include <logdepthbuf_pars_fragment>
varying vec3 tint;
varying float light;
varying float diameter;
void main(){
  #include <logdepthbuf_fragment>
  vec2 p = (gl_PointCoord - .5) * diameter;
  float r = length(p);
  float core = exp(-dot(p,p) * (1.3 / (1. + diameter*.023)));
  float halo = .115 * exp(-r * 11. / diameter);
  float rays = exp(-min(abs(p.x),abs(p.y))*3.) * exp(-r * 9. / diameter);
  float strength = core + halo + smoothstep(15.,50.,diameter)*.14*rays;
  gl_FragColor = vec4(tint * strength * light, 1.);
}`

export type Source = Star | GaiaStar
export function starId(star: Source): StarId {
  return typeof star.id === 'number' ? `hyg-${star.id}` : `gaia-${star.id}`
}
export function starPosition(star: Source, date: Date) {
  return 'g' in star ? gaiaPosition(star, date) : hygPosition(star, date)
}
function starMotion(star: Source) {
  return 'g' in star ? gaiaMotion(star) : star
}
function batch<T extends Source>(rows: T[], material: ShaderMaterial) {
  const pos = new Float32Array(rows.length * 3)
  const velocity = new Float32Array(rows.length * 3)
  const magnitude = new Float32Array(rows.length)
  const color = new Float32Array(rows.length)
  rows.forEach((star, i) => {
    const motion = starMotion(star)
    pos.set(motion.direction, 3 * i)
    velocity.set(motion.velocity, 3 * i)
    magnitude[i] = 'g' in star ? star.g : star.magnitude
    color[i] = 'g' in star ? ((star.bpRp ?? 0.8) + 0.3) / 2.95 : ((star.bv ?? 0.5) + 0.25) / 1.95
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(pos, 3))
  geometry.setAttribute('velocity', new BufferAttribute(velocity, 3))
  geometry.setAttribute('magnitude', new BufferAttribute(magnitude, 1))
  geometry.setAttribute('colorIndex', new BufferAttribute(color, 1))
  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = -5
  points.visible = false
  return { rows, points }
}

function material() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader,
    fragmentShader,
    uniforms: {
      years: { value: 0 },
      dpr: { value: 1 },
      exposure: { value: 1 },
      depthGain: { value: 0 },
      limitG: { value: 30 },
    },
  })
}

export function magnitudeLimit(fov: number, atlas: boolean) {
  return atlas
    ? Math.min(16, 10.1 + 5.5 * Math.log10(34 / fov))
    : Math.min(10, 8.65 + 2 * Math.log10(38 / fov))
}

function drawCount(rows: GaiaStar[], limit: number) {
  let lo = 0,
    hi = rows.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (rows[mid].g <= limit) lo = mid + 1
    else hi = mid
  }
  return lo
}

export class Sky {
  scene = new Scene()
  frame = new Quaternion()
  private clip = new Matrix4()
  private frustum = new Frustum()
  private bright = material()
  private faint = material()
  private pinned = material()
  private tiles = new Map<string, ReturnType<typeof batch<GaiaStar>>>()
  private hyg = new Map<number, Star>()
  private base?: ReturnType<typeof batch>
  readonly named = new Map<StarId, string>()
  readonly ready = this.loadHyg()
  private active?: Source
  private pin?: ReturnType<typeof batch>
  get selected() {
    return this.active
  }
  set selected(star: Source | undefined) {
    if (star === this.active) return
    this.pin?.points.removeFromParent()
    this.pin?.points.geometry.dispose()
    this.pin = undefined
    this.active = star
    if (star && 'g' in star) {
      this.pin = batch([star], this.pinned)
      this.pin.points.geometry.setDrawRange(0, 1)
      this.scene.add(this.pin.points)
    }
  }
  count = 0
  limit = 0
  // The selected source remains identifiable beyond the field's G cut.
  manualLimit = 0
  stream = new GaiaStream(
    (key, stars) => {
      const tile = batch(stars, this.faint)
      this.scene.add(tile.points)
      this.tiles.set(key, tile)
    },
    (key) => {
      const tile = this.tiles.get(key)!
      tile.points.removeFromParent()
      tile.points.geometry.dispose()
      this.tiles.delete(key)
    },
  )
  constructor() {
    this.scene.scale.setScalar(FAR * 0.9)
  }
  get brightCount() {
    return this.hyg.size
  }
  private async loadHyg() {
    const [stars, names] = await Promise.all([
      loadStars(hygEpoch),
      fetch(import.meta.env.BASE_URL + 'stars/hyg-names.json')
        .then((r) => r.json())
        .catch(() => ({})),
    ])
    if (!stars.length) return
    for (const star of stars) {
      this.hyg.set(star.id, star)
      if (typeof names?.[star.id] === 'string') this.named.set(starId(star), names[star.id])
    }
    this.base = batch(stars, this.bright)
    this.scene.add(this.base.points)
  }
  find(id: StarId) {
    if (this.selected && starId(this.selected) === id) return this.selected
    if (id.startsWith('hyg-')) return this.hyg.get(Number(id.slice(4)))
    const key = id.slice(5)
    for (const tile of this.tiles.values()) {
      const star = tile.rows.find((s) => s.id === key)
      if (star) return star
    }
  }
  async resolve(id: StarId) {
    if (id.startsWith('hyg-')) await this.ready
    return this.find(id) ?? (id.startsWith('gaia-') ? this.stream.lookup(id.slice(5)) : undefined)
  }
  render(
    camera: PerspectiveCamera,
    date: Date,
    dpr: number,
    exposure: number,
    atlas: boolean,
    stars: boolean,
    gaia: boolean,
    faintGain = 1,
  ) {
    this.scene.quaternion.copy(this.frame).multiply(toScene)
    this.scene.updateMatrix()
    // Clip unit vectors with an independent 0.01–2 range. The planetary
    // near/far ratio can approach machine precision alongside the ISS.
    this.clip.copy(camera.projectionMatrix)
    this.clip.elements[10] = -2.01 / 1.99
    this.clip.elements[14] = -0.04 / 1.99
    this.clip
      .multiply(camera.matrixWorldInverse)
      .multiply(new Matrix4().makeRotationFromQuaternion(this.scene.quaternion))
    this.frustum.setFromProjectionMatrix(this.clip)
    const autoLimit = magnitudeLimit(camera.fov, atlas)
    this.limit = this.manualLimit || autoLimit
    this.stream.update(gaia ? this.frustum : null, this.limit)
    const depthGain = atlas ? 2.45 + Math.max(0, autoLimit - 10) * 0.64 : 0
    for (const mat of [this.bright, this.faint, this.pinned]) {
      mat.uniforms.dpr.value = dpr
      mat.uniforms.depthGain.value = depthGain
      mat.uniforms.exposure.value = exposure
    }
    this.bright.uniforms.years.value = astronomicalTime(date).tt / 365.25
    this.faint.uniforms.years.value = gaiaYears(date)
    this.pinned.uniforms.years.value = this.faint.uniforms.years.value
    this.faint.uniforms.exposure.value *= faintGain
    this.faint.uniforms.limitG.value = this.limit
    if (this.pin && this.active && 'g' in this.active) {
      this.pin.points.visible = gaia && atlas && (this.active.g > this.limit || faintGain < 1)
      if (this.active.g <= this.limit) this.pinned.uniforms.exposure.value *= 1 - faintGain
      this.pinned.uniforms.depthGain.value = Math.max(depthGain, this.active.g - 6)
    }
    if (this.base) {
      this.base.points.visible = stars
      this.base.points.geometry.setDrawRange(0, this.brightCount)
    }
    this.count = 0
    for (const [key, { rows, points }] of this.tiles) {
      points.visible = gaia && this.stream.visible.has(key)
      if (!points.visible) continue
      const n = drawCount(rows, this.limit)
      points.geometry.setDrawRange(0, n)
      this.count += n
    }
  }
  project(star: Source) {
    const motion = starMotion(star)
    const years = ('g' in star ? this.faint : this.bright).uniforms.years.value
    const p = new Vector3(...motion.direction).addScaledVector(new Vector3(...motion.velocity), years)
    return this.projectDirection(p.normalize())
  }
  projectDirection(direction: Vector3) {
    if (!this.frustum.containsPoint(direction)) return
    const p = direction.clone().applyMatrix4(this.clip)
    return { x: ((1 + p.x) * innerWidth) / 2, y: ((1 - p.y) * innerHeight) / 2 }
  }
  pick(x: number, y: number, radius = 7) {
    let best = radius * radius,
      selected: Source | undefined
    const p = new Vector3(),
      v = new Vector3()
    const inspect = ({ points, rows }: ReturnType<typeof batch>) => {
      if (!points.visible) return
      const years = points.material.uniforms.years.value
      const { position, velocity } = points.geometry.attributes
      for (let i = 0; i < points.geometry.drawRange.count; i++) {
        p.fromBufferAttribute(position, i).addScaledVector(v.fromBufferAttribute(velocity, i), years)
        if (!this.frustum.containsPoint(p.normalize())) continue
        p.applyMatrix4(this.clip)
        const r2 = (((1 + p.x) * innerWidth) / 2 - x) ** 2 + (((1 - p.y) * innerHeight) / 2 - y) ** 2
        if (r2 < best) {
          best = r2
          selected = rows[i]
        }
      }
    }
    if (this.base) inspect(this.base)
    if (this.pin) inspect(this.pin)
    for (const tile of this.tiles.values()) inspect(tile)
    return selected && starId(selected)
  }
}
