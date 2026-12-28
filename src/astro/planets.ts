import {
  Body,
  CombineRotation,
  GeoMoon,
  GeoMoonState,
  HelioState,
  HelioVector,
  IdentityMatrix,
  JupiterMoons,
  KM_PER_AU,
  Pivot,
  PlanetOrbitalPeriod,
  RotationAxis,
  RotationMatrix,
  Rotation_ECL_EQJ,
  type StateVector,
} from 'astronomy-engine'
import type { Axes, Vec3 } from './index'
import { astronomicalTime } from './time'

const primary = {
  mercury: Body.Mercury,
  venus: Body.Venus,
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
  uranus: Body.Uranus,
  neptune: Body.Neptune,
}
type PrimaryId = keyof typeof primary
type JovianId = 'io' | 'europa' | 'ganymede' | 'callisto'
export type PlanetId = PrimaryId | JovianId

export interface Planet {
  name: string
  naif: number
  parent: 'sun' | 'jupiter'
  /** IAU semi-axes a (prime meridian), b and c (pole), in km. */
  radius: number
  axisB: number
  polar: number
  meanRadius: number
  /** Approximate sidereal period, also used to choose the orbit sampling window. */
  periodDays: number
}

function planet(
  id: PrimaryId,
  name: string,
  naif: number,
  radius: number,
  polar: number,
  meanRadius: number,
): Planet {
  return {
    name,
    naif,
    radius,
    axisB: radius,
    polar,
    meanRadius,
    parent: 'sun',
    periodDays: PlanetOrbitalPeriod(primary[id]),
  }
}

function jovian(
  name: string,
  naif: number,
  [radius, axisB, polar]: Vec3,
  meanRadius: number,
  periodDays: number,
): Planet {
  return { name, naif, radius, axisB, polar, meanRadius, periodDays, parent: 'jupiter' }
}

// Radii from NAIF pck00011 and JPL physical parameters. Source links in docs/planets.md.
export const planets: Record<PlanetId, Planet> = {
  mercury: planet('mercury', 'Меркурий', 199, 2440.53, 2438.26, 2439.4),
  venus: planet('venus', 'Венера', 299, 6051.8, 6051.8, 6051.8),
  mars: planet('mars', 'Марс', 499, 3396.19, 3376.2, 3389.5),
  jupiter: planet('jupiter', 'Юпитер', 599, 71492, 66854, 69911),
  saturn: planet('saturn', 'Сатурн', 699, 60268, 54364, 58232),
  uranus: planet('uranus', 'Уран', 799, 25559, 24973, 25362),
  neptune: planet('neptune', 'Нептун', 899, 24764, 24341, 24622),
  io: jovian('Ио', 501, [1829.4, 1819.4, 1815.7], 1821.49, 1.769137786),
  europa: jovian('Европа', 502, [1562.6, 1560.3, 1559.5], 1560.8, 3.551181041),
  ganymede: jovian('Ганимед', 503, [2631.2, 2631.2, 2631.2], 2631.2, 7.15455296),
  callisto: jovian('Каллисто', 504, [2410.3, 2410.3, 2410.3], 2410.3, 16.6890184),
}

export const eclipticAxes = Rotation_ECL_EQJ().rot as Axes
export interface PlanetState {
  /** Instantaneous geocentric position (km) in the shared ECEF frame. */
  position: Vec3
  /** Body axes X, Y and Z as ECEF unit column vectors. */
  axes: Axes
  /** Inertial velocity (km/s) relative to parent, expressed in EQJ. */
  velocity: Vec3
  /** Magnitude of velocity (km/s). */
  speed: number
}

function orientation(fixed: RotationMatrix, ra: number, dec: number, spin: number): Axes {
  const prime = Pivot(IdentityMatrix(), 2, spin % 360)
  const tilt = Pivot(prime, 0, 90 - dec)
  const inertial = Pivot(tilt, 2, 90 + ra)
  return CombineRotation(inertial, fixed).rot as Axes
}

// NAIF pck00011, BODY5_NUT_PREC_ANGLES (J3 … J8 only), degrees per Julian century.
const argumentsJ = [
  [283.9, 4850.7],
  [355.8, 1191.3],
  [119.9, 262.1],
  [229.8, 64.3],
  [352.25, 2382.6],
  [113.35, 6070],
]
// BODY50x_POLE_RA, POLE_DEC, PM and nonzero NUT_PREC terms. Each harmonic
// contributes sin(J) to right ascension and spin, cos(J) to declination.
const lunarRotation: Record<
  JovianId,
  { ra: number; dec: number; w: number; rate: number; harmonics: [number, number, number, number][] }
> = {
  io: {
    ra: 268.05,
    dec: 64.5,
    w: 200.39,
    rate: 203.4889538,
    harmonics: [
      [3, 0.094, 0.04, -0.085],
      [4, 0.024, 0.011, -0.022],
    ],
  },
  europa: {
    ra: 268.08,
    dec: 64.51,
    w: 36.022,
    rate: 101.3747235,
    harmonics: [
      [4, 1.086, 0.468, -0.98],
      [5, 0.06, 0.026, -0.054],
      [6, 0.015, 0.007, -0.014],
      [7, 0.009, 0.002, -0.008],
    ],
  },
  ganymede: {
    ra: 268.2,
    dec: 64.57,
    w: 44.064,
    rate: 50.3176081,
    harmonics: [
      [4, -0.037, -0.016, 0.033],
      [5, 0.431, 0.186, -0.389],
      [6, 0.091, 0.039, -0.082],
    ],
  },
  callisto: {
    ra: 268.72,
    dec: 64.83,
    w: 259.51,
    rate: 21.5710715,
    harmonics: [
      [5, -0.068, -0.029, 0.061],
      [6, 0.59, 0.254, -0.533],
      [8, 0.01, -0.004, -0.009],
    ],
  },
}

function jovianOrientation(id: JovianId, fixed: RotationMatrix, tt: number) {
  const model = lunarRotation[id]
  const T = tt / 36525
  let ra = model.ra - 0.009 * T
  let dec = model.dec + 0.003 * T
  let w = model.w + model.rate * tt
  for (const [j, alpha, delta, spin] of model.harmonics) {
    const [phase, rate] = argumentsJ[j - 3]
    const angle = ((phase + rate * T) * Math.PI) / 180
    ra += alpha * Math.sin(angle)
    dec += delta * Math.cos(angle)
    w += spin * Math.sin(angle)
  }
  return orientation(fixed, ra, dec, w)
}

function ecef(axes: Axes, x: number, y: number, z: number): Vec3 {
  const [a, b, c] = axes
  return [
    (x * a[0] + y * b[0] + z * c[0]) * KM_PER_AU,
    (x * a[1] + y * b[1] + z * c[1]) * KM_PER_AU,
    (x * a[2] + y * b[2] + z * c[2]) * KM_PER_AU,
  ]
}

function state(v: StateVector, position: Vec3, axes: Axes): PlanetState {
  const scale = KM_PER_AU / 86400
  const velocity: Vec3 = [v.vx * scale, v.vy * scale, v.vz * scale]
  return { position, axes, velocity, speed: Math.hypot(...velocity) }
}

/** Use ephemeris(date).starAxes for the same instant, without light-time or aberration. */
export function planetStates(date: Date, starAxes: Axes): Record<PlanetId, PlanetState> {
  const time = astronomicalTime(date)
  const earth = HelioVector(Body.Earth, time)
  const fixed = new RotationMatrix(starAxes)
  const out = {} as Record<PlanetId, PlanetState>
  for (const id of Object.keys(primary) as PrimaryId[]) {
    const body = primary[id]
    const v = HelioState(body, time)
    const axis = RotationAxis(body, time)
    const p = ecef(starAxes, v.x - earth.x, v.y - earth.y, v.z - earth.z)
    out[id] = state(v, p, orientation(fixed, axis.ra * 15, axis.dec, axis.spin))
  }
  const moons = JupiterMoons(time)
  const [x, y, z] = out.jupiter.position
  for (const id of Object.keys(lunarRotation) as JovianId[]) {
    const v = moons[id]
    const [dx, dy, dz] = ecef(starAxes, v.x, v.y, v.z)
    out[id] = state(v, [x + dx, y + dy, z + dz], jovianOrientation(id, fixed, time.tt))
  }
  return out
}

function isJovian(id: PlanetId | 'earth'): id is JovianId {
  return id !== 'earth' && planets[id].parent === 'jupiter'
}

/** Instantaneous normal of the Moon's geocentric orbit in EQJ. */
export function lunarPole(date: Date): Vec3 {
  const { x, y, z, vx, vy, vz } = GeoMoonState(astronomicalTime(date))
  const a = y * vz - z * vy
  const b = z * vx - x * vz
  const c = x * vy - y * vx
  const length = Math.hypot(a, b, c)
  return [a / length, b / length, c / length]
}

/** One sampled sidereal period starting at date. Each point is parent-relative, EQJ km.
 * Rotate the whole line at display time. Perturbed trajectories need not close exactly. */
export function orbitPath(id: PlanetId | 'earth' | 'moon', date: Date, segments = 192): Vec3[] {
  if (!Number.isInteger(segments) || segments < 3 || segments > 16384)
    throw new RangeError('Orbit segments must be an integer in [3,16384]')
  const days =
    id === 'earth' ? PlanetOrbitalPeriod(Body.Earth) : id === 'moon' ? 27.32166 : planets[id].periodDays
  const step = (days * 86400000) / segments
  return Array.from({ length: segments + 1 }, (_, i) => {
    const t = astronomicalTime(new Date(+date + i * step))
    const v =
      id === 'moon'
        ? GeoMoon(t)
        : isJovian(id)
          ? JupiterMoons(t)[id]
          : HelioVector(id === 'earth' ? Body.Earth : primary[id], t)
    return [v.x * KM_PER_AU, v.y * KM_PER_AU, v.z * KM_PER_AU]
  })
}
