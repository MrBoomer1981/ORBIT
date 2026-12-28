import type { Vec3 } from './index'

export const MOON_RADIUS_KM = 1737.4
export const SUN_RADIUS_KM = 695700
const EARTH_A = 6378.137
const STRETCH_Z = 1 / (1 - 1 / 298.257223563) // WGS84

const acos = (x: number) => Math.acos(Math.max(-1, Math.min(1, x)))

/** Unobscured fraction of the area of a circular solar disk. Angles in radians. */
function uncovered(sun: number, body: number, angle: number): number {
  if (angle >= sun + body) return 1
  if (body >= angle + sun) return 0
  if (sun >= angle + body) return 1 - (body / sun) ** 2
  const a = (angle * angle + sun * sun - body * body) / (2 * angle)
  const segment = (r: number, x: number) =>
    r * r * acos(x / r) - x * Math.sqrt(Math.max(0, r * r - x * x))
  const overlap = segment(sun, a) + segment(body, angle - a)
  return Math.max(0, Math.min(1, 1 - overlap / (Math.PI * sun * sun)))
}

/**
 * Fraction of the solar disk visible to an observer outside Earth, in ECEF km.
 * The ellipsoid is stretched to a sphere for the limb test. The solar disk
 * remains circular. Simultaneous partial occultations use the deeper one.
 */
export function solarVisibility(observer: Vec3, sun: Vec3, moon?: Vec3): number {
  const [x, y, z] = observer
  const sx = sun[0] - x,
    sy = sun[1] - y,
    sz = sun[2] - z
  const distance = Math.hypot(sx, sy, sz)
  if (distance <= SUN_RADIUS_KM) return 1
  const solarAngle = Math.asin(SUN_RADIUS_KM / distance)

  function visibility(dx: number, dy: number, dz: number, radius: number, k: number): number {
    const length = Math.hypot(dx, dy, dz * k)
    if (length === 0 || length >= distance) return 1
    const dot = sx * dx + sy * dy + sz * dz * k * k
    const angle = acos(dot / (length * Math.hypot(sx, sy, sz * k)))
    return uncovered(solarAngle, Math.asin(Math.min(1, radius / length)), angle)
  }
  const daylight = visibility(-x, -y, -z, EARTH_A, STRETCH_Z)
  if (!moon || !daylight) return daylight
  return Math.min(daylight, visibility(moon[0] - x, moon[1] - y, moon[2] - z, MOON_RADIUS_KM, 1))
}
