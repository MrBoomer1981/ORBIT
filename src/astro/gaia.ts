import type { Vec3 } from './index'
import { astronomicalTime } from './time'

/** ICRS at J2016.0 TCB. Angles in degrees, parallax in mas, proper motion
 * in mas/yr, radial velocity in km/s, temperature in K and luminosity in L☉. */
export interface GaiaStar {
  id: string
  ra: number
  dec: number
  g: number
  bpRp: number | null
  parallax: number | null
  parallaxError: number | null
  pmra: number | null
  pmdec: number | null
  radialVelocity: number | null
  teff: number | null
  luminosity: number | null
  ruwe: number | null
}

const recordBytes = 64
// The high bits of a DR3 source ID encode a nested level-12 HEALPix index.
const sourceLimit = 12n * 4n ** 12n * 2n ** 35n

/** Decode one little-endian octree leaf. Keep all 64 bits of each Gaia ID. */
export function decodeGaia(buffer: ArrayBuffer): GaiaStar[] {
  if (!buffer.byteLength || buffer.byteLength % recordBytes) throw Error('Invalid Gaia tile length')
  const view = new DataView(buffer)
  const stars: GaiaStar[] = []
  const ids = new Set<bigint>()
  function optional(offset: number) {
    const value = view.getFloat32(offset, true)
    if (Number.isNaN(value)) return null
    if (!Number.isFinite(value)) throw Error('Invalid Gaia measurement')
    return value
  }
  for (let offset = 0; offset < buffer.byteLength; offset += recordBytes) {
    const id = view.getBigUint64(offset, true)
    if (!id || id >= sourceLimit || ids.has(id)) throw Error('Invalid Gaia source ID')
    ids.add(id)
    const ra = view.getFloat64(offset + 8, true)
    const dec = view.getFloat64(offset + 16, true)
    const g = view.getFloat32(offset + 24, true)
    if (!(ra >= 0 && ra < 360 && dec >= -90 && dec <= 90)) throw Error('Invalid Gaia coordinates')
    if (!(g >= -5 && g <= 30) || (stars.length && g < stars[stars.length - 1].g))
      throw Error('Invalid Gaia magnitude or tile order')
    const star = {
      id: id.toString(),
      ra,
      dec,
      g,
      bpRp: optional(offset + 28),
      parallax: optional(offset + 32),
      parallaxError: optional(offset + 36),
      pmra: optional(offset + 40),
      pmdec: optional(offset + 44),
      radialVelocity: optional(offset + 48),
      teff: optional(offset + 52),
      luminosity: optional(offset + 56),
      ruwe: optional(offset + 60),
    }
    // A fitted parallax can be negative even though its uncertainty must be positive.
    for (const value of [star.parallaxError, star.teff, star.luminosity, star.ruwe]) {
      if (value !== null && value <= 0) throw Error('Invalid Gaia physical parameter')
    }
    stars.push(star)
  }
  return stars
}

/** Julian years since J2016.0 TCB. Invert IAU 2006 B3 with TT ≈ TDB,
 * neglecting the millisecond-scale periodic difference at the geocentre. */
export function gaiaYears(date: Date) {
  const tdb = astronomicalTime(date).tt
  const lb = 1.550519768e-8
  const t0 = 2443144.5003725 - 2451545
  const tcb = tdb + ((tdb - t0) * lb + 0.0000655 / 86400) / (1 - lb)
  return tcb / 365.25 - 16
}

const radPerDeg = Math.PI / 180
const radPerMas = radPerDeg / 3600000
const auPerYearKms = 149597870.7 / (365.25 * 86400)

function measuredParallax({ parallax, parallaxError }: GaiaStar) {
  if (parallax === null || !parallaxError || parallaxError <= 0 || parallax < 10 * parallaxError)
    return null
  return parallax
}

/** Uniform barycentric motion in units of the source's initial distance.
 * Gaia DR3 documentation §4.1.7, equations 4.8–4.9. The renderer evaluates
 * normalize(direction + years * velocity) using the same two vectors. */
export function gaiaMotion(star: GaiaStar): { direction: Vec3; velocity: Vec3 } {
  const ra = star.ra * radPerDeg
  const dec = star.dec * radPerDeg
  const sinRa = Math.sin(ra)
  const cosRa = Math.cos(ra)
  const sinDec = Math.sin(dec)
  const cosDec = Math.cos(dec)
  const direction: Vec3 = [cosDec * cosRa, cosDec * sinRa, sinDec]
  // Gaia's pmra is already μ_α cos δ projected onto the local east vector.
  const east = (star.pmra ?? 0) * radPerMas
  const north = (star.pmdec ?? 0) * radPerMas
  const radial = ((star.radialVelocity ?? 0) * (measuredParallax(star) ?? 0) * radPerMas) / auPerYearKms
  const velocity: Vec3 = [
    -east * sinRa - north * sinDec * cosRa + radial * direction[0],
    east * cosRa - north * sinDec * sinRa + radial * direction[1],
    north * cosDec + radial * sinDec,
  ]
  return { direction, velocity }
}

/** Barycentric ICRS coordinates in degrees and an inverse-parallax distance
 * estimate propagated to the simulation date for sources with S/N ≥ 10. */
export function gaiaPosition(star: GaiaStar, date: Date) {
  const years = gaiaYears(date)
  const { direction, velocity } = gaiaMotion(star)
  const x = direction[0] + velocity[0] * years
  const y = direction[1] + velocity[1] * years
  const z = direction[2] + velocity[2] * years
  const length = Math.hypot(x, y, z)
  const parallax = measuredParallax(star)
  return {
    direction: [x / length, y / length, z / length] as Vec3,
    ra: (Math.atan2(y, x) / radPerDeg + 360) % 360,
    dec: Math.atan2(z, Math.hypot(x, y)) / radPerDeg,
    distancePc: parallax === null ? null : (1000 * length) / parallax,
  }
}
