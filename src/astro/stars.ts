import type { Vec3 } from './index'
import { astronomicalTime } from './time'

export interface Star {
  id: number
  /** EQJ direction corrected for space motion at the requested epoch. */
  direction: Vec3
  /** Space motion in units of the epoch distance per Julian year. */
  velocity: Vec3
  distancePc: number | null
  yearsSinceJ2000: number
  magnitude: number
  /** Johnson B−V, absent for some HYG entries. */
  bv: number | null
}

type Row = [number, number, number | null, number, number, number, number, number, number]

export const hygEpoch = new Date('2000-01-01T11:58:55.816Z')

export function hygPosition(star: Star, date: Date) {
  const years = astronomicalTime(date).tt / 365.25 - star.yearsSinceJ2000
  const [x, y, z] = star.direction.map((v, i) => v + years * star.velocity[i])
  const d = Math.hypot(x, y, z)
  return {
    direction: [x / d, y / d, z / d] as Vec3,
    ra: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360,
    dec: (Math.asin(z / d) * 180) / Math.PI,
    distancePc: star.distancePc === null ? null : d * star.distancePc,
  }
}

/** HYG v4.1, David Nash, CC BY-SA 4.0. See public/stars/NOTICE.txt. */
export function starsAt(rows: unknown, date: Date): Star[] {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Empty HYG catalog')
  const years = astronomicalTime(date).tt / 365.25
  return rows.map((row): Star => {
    if (
      !Array.isArray(row) ||
      row.length !== 9 ||
      !row.every((v, i) => Number.isFinite(v) || (i === 2 && v === null))
    ) {
      throw new Error('Invalid HYG record')
    }
    // Positions (pc) and velocities (pc/year) share the same inertial frame.
    // Test the sentinel at J2000, before propagation changes its norm.
    const [id, magnitude, bv, x, y, z, vx, vy, vz] = row as Row
    const a = x + vx * years,
      b = y + vy * years,
      c = z + vz * years
    const d = Math.hypot(a, b, c)
    if (!d || !Number.isFinite(d)) throw new Error('Invalid HYG direction')
    return {
      id,
      magnitude,
      bv,
      yearsSinceJ2000: years,
      direction: [a / d, b / d, c / d],
      velocity: [vx / d, vy / d, vz / d],
      distancePc: Math.hypot(x, y, z) >= 99999 ? null : d,
    }
  })
}

/** Load the packaged snapshot in Vite and Electron. A missing file leaves an empty sky. */
export async function loadStars(date = new Date()): Promise<Star[]> {
  try {
    const response = await fetch(import.meta.env.BASE_URL + 'stars/hyg-v41.json')
    if (!response.ok) throw new Error('HYG HTTP ' + response.status)
    return starsAt(await response.json(), date)
  } catch (error) {
    console.warn('HYG 4.1 unavailable', error)
    return []
  }
}
