import type { Vector3, PerspectiveCamera } from 'three'
import {
  AU,
  isJovian,
  isOverview,
  isVisitor,
  overviews,
  parentView,
  type Overview,
  type Target,
} from './destinations'

export type Position = (id: Target) => Vector3 | undefined
export function primary(id: Target): Target {
  if (!isOverview(id)) return id
  return id === 'lunar' ? 'earth' : id === 'jovian' ? 'jupiter' : 'sun'
}

// These are links in the target hierarchy, independent of the current observer.
export function lineage(id: Target): { body: Target; scope: Overview }[] {
  const links: { body: Target; scope: Overview }[] = [{ body: 'system', scope: 'system' }]
  if (typeof id === 'number' || id === 'moon') links.push({ body: 'earth', scope: 'lunar' })
  if (isJovian(id) && id !== 'jupiter' && id !== 'jovian')
    links.push({ body: 'jupiter', scope: 'jovian' })
  if (id !== 'system') links.push({ body: id, scope: isOverview(id) ? id : parentView(id) })
  return links
}

export function nearest(eye: Vector3, ids: Iterable<Target>, at: Position) {
  let body: Target = 'sun'
  let distance = Infinity
  for (const id of ids) {
    const d = at(id)?.distanceTo(eye)
    if (d !== undefined && d < distance) {
      body = id
      distance = d
    }
  }
  return { body, distance }
}

// Fit a sphere around the physical parent. Keep the two local neighborhoods
// distinct even when the observer's original focus no longer describes its eye.
export function overviewFor(
  eye: Vector3,
  target: Target,
  at: Position,
  local = false,
): { scope: Overview; radius: number } {
  const end = local ? eye : (at(target) ?? eye)
  const extent = (p: Vector3) => Math.max(p.distanceTo(eye), p.distanceTo(end))
  const earth = at('earth')!,
    jupiter = at('jupiter')!,
    sun = at('sun')!
  if (extent(earth) <= 1.5e6)
    return { scope: 'lunar', radius: Math.max(overviews.lunar.radius, extent(earth) * 1.12) }
  if (extent(jupiter) <= 6e6)
    return { scope: 'jovian', radius: Math.max(overviews.jovian.radius, extent(jupiter) * 1.12) }
  const reach = extent(sun)
  const scope =
    !local && isVisitor(target)
      ? parentView(target)
      : reach > 32 * AU
        ? 'reach'
        : reach > 1.76 * AU
          ? 'system'
          : 'inner'
  return {
    scope,
    radius: Math.max(
      scope === 'inner' ? overviews.inner.radius : scope === 'system' ? 3 * AU : overviews[scope].radius,
      reach * 1.14,
    ),
  }
}

export function screenDirection(camera: PerspectiveCamera, offset: Vector3) {
  const v = offset.clone().applyQuaternion(camera.quaternion.clone().invert())
  return Math.hypot(v.x, v.y) < 1e-10 ? -Math.PI / 2 : Math.atan2(-v.y, v.x)
}

export function scaleBar(distance: number, fov: number, height: number) {
  const perPixel = (2 * distance * Math.tan((fov * Math.PI) / 360)) / height
  const raw = perPixel * 120
  const unit = raw > AU * 0.12 ? AU : 1
  const power = 10 ** Math.floor(Math.log10(raw / unit))
  const size = ([5, 2, 1].find((n) => n * power <= raw / unit) ?? 1) * power
  return { size, unit, pixels: (size * unit) / perPixel }
}
