import {
  Body,
  CombineRotation,
  GeoMoon,
  HelioVector,
  IdentityMatrix,
  KM_PER_AU,
  Pivot,
  RotateVector,
  RotationAxis,
  Rotation_EQJ_EQD,
  SiderealTime,
  type Vector,
} from 'astronomy-engine'
import { astronomicalTime } from './time'

export { loadStars, type Star } from './stars'
export { solarVisibility, MOON_RADIUS_KM, SUN_RADIUS_KM } from './shadow'

export type Vec3 = [number, number, number]
/** Column vectors in the destination frame, one for each source axis. */
export type Axes = [Vec3, Vec3, Vec3]

export interface Ephemeris {
  /** Geometric, simultaneous, geocentric ECEF positions in km. */
  sun: Vec3
  moon: Vec3
  /** Lunar prime meridian, 90° east and north pole in ECEF. */
  moonAxes: Axes
  /** EQJ (mean equator and equinox J2000) basis in ECEF. */
  starAxes: Axes
}

/** Calculated positions, without light travel time, aberration or refraction. */
export function ephemeris(date: Date): Ephemeris {
  const time = astronomicalTime(date)
  // True equator/equinox of date (precession + nutation), then GAST westward.
  const fixed = Pivot(Rotation_EQJ_EQD(time), 2, -15 * SiderealTime(time))
  const axis = RotationAxis(Body.Moon, time)
  const prime = Pivot(IdentityMatrix(), 2, axis.spin)
  const tilt = Pivot(prime, 0, 90 - axis.dec)
  const lunarToEqj = Pivot(tilt, 2, 90 + 15 * axis.ra)

  function toKm(vector: Vector, factor = KM_PER_AU): Vec3 {
    const { x, y, z } = RotateVector(fixed, vector)
    return [x * factor, y * factor, z * factor]
  }

  return {
    sun: toKm(HelioVector(Body.Earth, time), -KM_PER_AU),
    moon: toKm(GeoMoon(time)),
    starAxes: fixed.rot as Axes,
    moonAxes: CombineRotation(lunarToEqj, fixed).rot as Axes,
  }
}
