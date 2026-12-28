import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineLoop,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  MathUtils,
  type PerspectiveCamera,
} from 'three'
import { loadRedshifts, type RedshiftGalaxy } from '../astro/redshift'
import type { MapId } from '../engine/destinations'
import { dotVertex, dotFragment } from './shaders'
import { vector } from './coordinates'
import type { Flight } from './camera'

// The map is a separate scene. The factor keeps the orbit camera's clip
// range well conditioned. These coordinates never enter the ephemeris.
export const unitsPerMpc = 1e6
export const guideRadii = [50, 100, 200]
export class GalaxyMap {
  scene = new Scene()
  rows: RedshiftGalaxy[] = []
  within100 = 0
  private index = new Map<string, RedshiftGalaxy>()
  private guides = new Group()
  private geometry = new BufferGeometry()
  private material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: dotVertex,
    fragmentShader: dotFragment,
    uniforms: { dpr: { value: 1 }, intensity: { value: 1 } },
  })
  private loading?: Promise<boolean>
  constructor() {
    const points = new Points(this.geometry, this.material)
    points.frustumCulled = false
    this.scene.add(points, this.guides)
    const line = new LineBasicMaterial({
      transparent: true,
      opacity: 0.22,
      color: 0x79a8c6,
      depthWrite: false,
    })
    for (const radius of guideRadii) {
      const path = Array.from({ length: 256 }, (_, i) => {
        const t = (i * Math.PI) / 128
        return new Vector3(Math.cos(t), 0, Math.sin(t)).multiplyScalar(radius * unitsPerMpc)
      })
      this.guides.add(new LineLoop(new BufferGeometry().setFromPoints(path), line))
    }
  }
  load() {
    return (this.loading ??= loadRedshifts()
      .then((rows) => {
        const positions: number[] = [],
          colors: number[] = [],
          sizes: number[] = []
        for (const row of rows) {
          this.index.set(row.id, row)
          vector(row.position).multiplyScalar(unitsPerMpc).toArray(positions, positions.length)
          const d = row.distanceMpc
          const t = MathUtils.smoothstep(d, 30, 215)
          colors.push(0.35 + 0.68 * t, 0.75 - 0.3 * t, 1.1 - 0.87 * t)
          sizes.push(2.8 + MathUtils.clamp((11.75 - row.kMag) * 0.75, 0, 4))
        }
        this.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
        this.geometry.setAttribute('radius', new Float32BufferAttribute(sizes, 1))
        this.geometry.setAttribute('tint', new Float32BufferAttribute(colors, 3))
        this.within100 = rows.filter((g) => g.distanceMpc <= 100).length
        this.rows = rows
        return true
      })
      .catch(() => {
        this.loading = undefined
        return false
      }))
  }
  find(id: MapId) {
    return this.index.get(id.slice(4))
  }
  at(id: MapId) {
    if (id === 'web') return new Vector3()
    const row = this.find(id)
    return row && vector(row.position).multiplyScalar(unitsPerMpc)
  }
  update(f: Flight, dpr: number, exposure: number, guides: boolean) {
    this.scene.position.copy(f.eye).negate()
    this.guides.visible = guides
    this.material.uniforms.dpr.value = dpr * MathUtils.clamp((570e6 / f.distance) ** 0.26, 0.78, 2.4)
    this.material.uniforms.intensity.value =
      exposure * MathUtils.clamp((455e6 / f.distance) ** 0.6, 0.19, 1.5)
  }
  project(p: Vector3, camera: PerspectiveCamera) {
    p.add(this.scene.position).project(camera)
    if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || Math.abs(p.z) > 1) return
    return { x: ((1 + p.x) * innerWidth) / 2, y: ((1 - p.y) * innerHeight) / 2 }
  }
  pick(x: number, y: number, camera: PerspectiveCamera): MapId | undefined {
    const p = new Vector3()
    let best = 8 * 8,
      selected: MapId | undefined
    const pos = this.geometry.getAttribute('position')
    for (let i = 0; i < this.rows.length; i++) {
      const spot = this.project(p.fromBufferAttribute(pos, i), camera)
      if (!spot) continue
      const d = (spot.x - x) ** 2 + (spot.y - y) ** 2
      if (d < best) {
        best = d
        selected = `web-${this.rows[i].id}`
      }
    }
    return selected
  }
}
