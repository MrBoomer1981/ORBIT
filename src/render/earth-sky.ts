import { MathUtils as M, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import type { DeepObject } from '../astro/deep'
import { isDeep, isStar, type StarId } from '../engine/destinations'
import { FAR } from './camera'
import { equatorial, fieldAxes, fieldCorners } from './deep'
import type { Observatory } from './scene'

// Use the spatial sample's epoch for the stellar backdrop and target directions.
const epoch = new Date('2016-01-01T11:58:32.733Z')
export type SkyObject =
  | DeepObject
  | {
      id: StarId
      ra: number
      dec: number
      constellation: string
      distance: number
    }
type Mode = 'photo' | 'context'
type Point = { x: number; y: number }
type Landmark = Point & { id: StarId; name: string; magnitude: number }
type Pose = { orientation: Quaternion; fov: number }
type Transition = { from: Pose; to: Pose; elapsed: number; duration: number }

export interface SkySnapshot {
  object: SkyObject
  mode: Mode
  pose: Pose
  photo?: Pose
}

// Keep the pointing direction in the same inertial equatorial XYZ as the
// registered image and its footprint. The camera looks along local −Z.
const toScene = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)
function aim({ ra, dec }: Pick<DeepObject, 'ra' | 'dec'>, fov: number): Pose {
  const { radial, right, up } = fieldAxes({ ra, dec })
  const orientation = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(right, up, radial.negate()),
  )
  return { orientation, fov }
}

// This camera has no spatial baseline. Its wheel input changes only the
// vertical angle of view. The 3D atlas retains its own camera throughout.
export class EarthSky {
  readonly camera = new PerspectiveCamera(42, 1, FAR * 0.001, FAR)
  offsetX = 0
  object?: SkyObject
  mode: Mode = 'context'
  private pose: Pose = { orientation: new Quaternion(), fov: 42 }
  private savedPhoto?: Pose
  private transition?: Transition
  private wanted = 42
  private corners: Vector3[] = []
  readonly stars: Landmark[] = []
  readonly outline: Point[] = []
  spot?: Point

  constructor(private view: Observatory) {}

  get active() {
    return !!this.object
  }
  get fov() {
    return this.pose.fov
  }
  get moving() {
    return !!this.transition || this.fov !== this.wanted
  }

  private setObject(object: SkyObject) {
    this.object = object
    this.view.sky.selected = undefined
    if (isStar(object.id)) {
      void this.view.sky.resolve(object.id).then((star) => {
        if (this.object === object) this.view.sky.selected = star
      })
    }
    const field = isDeep(object.id) ? this.view.deep.fields.get(object.id) : undefined
    this.corners = field ? fieldCorners(field) : []
    this.view.deep.show(field?.id)
  }
  private initial() {
    const object = this.object!
    const deep = this.view.deep
    if ('distance' in object) return aim(object, 42)
    return aim(deep.fields.get(object.id) ?? object, deep.fov(object))
  }
  open(object: SkyObject, mode: Mode = 'photo') {
    this.setObject(object)
    this.mode = mode
    this.savedPhoto = undefined
    this.move(mode === 'photo' ? this.initial() : aim(object, 42), true)
  }
  close() {
    this.object = undefined
    this.savedPhoto = undefined
    this.transition = undefined
    this.spot = undefined
    this.wanted = this.fov
    this.corners = []
    this.stars.length = this.outline.length = 0
    this.view.sky.selected = undefined
    this.view.deep.show()
  }

  // Poses are replaced as a unit. Save the displayed frame, including a
  // partial wheel move, rather than replaying pending inertia on return.
  snapshot(): SkySnapshot | undefined {
    if (this.object)
      return { object: this.object, mode: this.mode, pose: this.pose, photo: this.savedPhoto }
  }
  restore(s: SkySnapshot) {
    this.setObject(s.object)
    this.mode = s.mode
    this.savedPhoto = s.photo
    this.move(s.pose, true)
  }
  where(fov = 42) {
    if (!this.object) return
    if (this.mode === 'photo') this.savedPhoto = this.pose
    this.mode = 'context'
    this.move(aim(this.object, fov))
  }
  photo() {
    if (!this.object) return
    this.mode = 'photo'
    this.move(this.savedPhoto ?? this.initial())
  }
  center() {
    if (this.object) this.move(this.mode === 'photo' ? this.initial() : aim(this.object, this.fov))
  }

  private move(to: Pose, instant = false) {
    this.wanted = to.fov
    if (instant || this.view.flight.reducedMotion) {
      this.transition = undefined
      this.pose = to
      return
    }
    const duration = 0.45 + 0.13 * Math.abs(Math.log(to.fov / this.fov))
    this.transition = { from: this.pose, to, elapsed: 0, duration }
  }
  zoom(amount: number) {
    if (!amount) return
    if (this.transition || (this.wanted - this.fov) * amount < 0) this.wanted = this.fov
    this.transition = undefined
    this.wanted = M.clamp(this.wanted * Math.exp(amount), 0.01, 90)
  }
  spin(dx: number, dy: number) {
    if (this.transition) this.wanted = this.fov
    this.transition = undefined
    const scale = (2 * Math.tan(M.degToRad(this.fov) / 2)) / innerHeight
    const ray = new Vector3(dx * scale, -dy * scale, -1).normalize()
    const delta = new Quaternion().setFromUnitVectors(ray, new Vector3(0, 0, -1))
    this.pose = { orientation: this.pose.orientation.clone().multiply(delta).normalize(), fov: this.fov }
  }
  private advance(dt: number) {
    const t = this.transition
    if (t) {
      t.elapsed += dt
      if (this.view.flight.reducedMotion || t.elapsed >= t.duration) {
        this.pose = t.to
        this.transition = undefined
        return
      }
      const progress = M.smootherstep(t.elapsed, 0, t.duration)
      const fov = t.from.fov * (t.to.fov / t.from.fov) ** progress
      // Do most of the pan at the wider end of the move. Even a small
      // change of direction can carry a narrow photo out of the viewport.
      const span = t.to.fov - t.from.fov
      const turn = Math.abs(span) > 1e-8 ? (fov - t.from.fov) / span : progress
      this.pose = { orientation: t.from.orientation.clone().slerp(t.to.orientation, turn), fov }
    } else if (this.fov !== this.wanted) {
      const delta = Math.log(this.wanted / this.fov)
      const fov =
        this.view.flight.reducedMotion || Math.abs(delta) < 0.0001
          ? this.wanted
          : this.fov * Math.exp(M.clamp(delta * (1 - Math.exp(-14 * dt)), -7 * dt, 7 * dt))
      this.pose = { ...this.pose, fov }
    }
  }

  project(ra: number, dec: number) {
    return this.view.sky.projectDirection(equatorial(ra, dec))
  }
  private projectFrame() {
    this.outline.length = 0
    const inverse = this.pose.orientation.clone().invert()
    for (const corner of this.corners) {
      const p = corner.clone().applyQuaternion(inverse)
      if (p.z >= -1e-6) {
        this.outline.length = 0
        return
      }
      // Retain off-screen corners for partially visible fields.
      p.applyMatrix4(this.camera.projectionMatrix)
      this.outline.push({ x: ((1 + p.x) * innerWidth) / 2, y: ((1 - p.y) * innerHeight) / 2 })
    }
  }
  render(dt: number) {
    if (!this.object) return
    this.advance(dt)
    const { sky, renderer, deep, pixelRatio } = this.view
    const camera = this.camera
    camera.aspect = innerWidth / innerHeight
    camera.fov = this.fov
    camera.quaternion.copy(sky.frame).multiply(toScene).multiply(this.pose.orientation)
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[8] = (-2 * this.offsetX) / innerWidth
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
    // Wide fields show HYG landmarks while the fainter tiles load.
    // Introduce Gaia as the field narrows without a visible tile boundary.
    const gain = 1 - M.smootherstep(this.fov, 9, 38)
    sky.render(camera, epoch, pixelRatio, 0.86, true, true, true, gain)
    deep.update(dt, 1)
    renderer.render(sky.scene, camera)
    if (this.mode === 'photo') return
    this.spot = this.project(this.object.ra, this.object.dec)
    this.projectFrame()
    this.stars.length = 0
    for (const [id, name] of sky.named) {
      const star = sky.find(id)
      if (!star || 'g' in star) continue
      const point = sky.project(star)
      if (point) this.stars.push({ id, name, ...point, magnitude: star.magnitude })
    }
    this.stars.sort((a, b) => a.magnitude - b.magnitude)
  }
}
