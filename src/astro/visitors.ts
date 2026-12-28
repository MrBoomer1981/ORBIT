import { Body, HelioVector, KM_PER_AU } from 'astronomy-engine'
import type { Axes, Vec3 } from './index'
import { astronomicalTime } from './time'
import tables from './fixtures/visitors.json'

export type VisitorId = keyof typeof tables

interface Visitor {
  name: string
  type: 'asteroid' | 'comet' | 'mission' | 'dwarf'
  aliases: string
  start: string
  end: string
  source: string
  updatedAt: string
  solution: string
  stepDays: number
  command: string
}

function visitor(
  id: VisitorId,
  name: string,
  type: Visitor['type'],
  aliases: string,
  code: string,
): Visitor {
  const { start, end, updatedAt, solution, stepDays, command } = tables[id]
  return {
    name,
    type,
    aliases,
    start,
    end,
    updatedAt,
    solution,
    stepDays,
    command,
    source: 'JPL Horizons · ' + code,
  }
}

export const visitors: Record<VisitorId, Visitor> = {
  ceres: visitor('ceres', 'Церера', 'dwarf', '1 Ceres A801 AA', '1 Ceres'),
  vesta: visitor('vesta', 'Веста', 'asteroid', '4 Vesta A807 FA', '4 Vesta'),
  eros: visitor('eros', 'Эрос', 'asteroid', '433 Eros A898 PA', '433 Eros'),
  halley: visitor('halley', 'Галлея', 'comet', 'комета Галлея 1P/Halley', '1P'),
  churyumov: visitor(
    'churyumov',
    'Чурюмова — Герасименко',
    'comet',
    'комета Чурюмова-Герасименко 67P/Churyumov-Gerasimenko',
    '67P',
  ),
  voyager1: visitor('voyager1', 'Вояджер-1', 'mission', 'Вояджер 1 Voyager 1 Voyager-1 NASA -31', '−31'),
  newhorizons: visitor('newhorizons', 'Новые горизонты', 'mission', 'New Horizons NASA -98', '−98'),
}

export interface VisitorState {
  /** Instantaneous geocentric ECEF position, km. */
  position: Vec3
  /** Geometric heliocentric vector, ICRF treated as EQJ, km. */
  heliocentric: Vec3
  /** Heliocentric inertial velocity, km/s, in the same inertial basis. */
  velocity: Vec3
  speed: number
}

/** Quintic Hermite interpolation of three uniformly spaced JPL Horizons states.
 * Coordinates are interpolated as offsets from the left knot for numerical stability.
 * Reference vectors between knots are kept separately for regression checks only.
 */
function sample(id: VisitorId, u: number) {
  const { knots, stepDays } = tables[id]
  const h = stepDays * 86400
  const i = Math.min(Math.floor(u), knots.length - 2)
  const t = u - i
  const k = i === 0 ? 2 : -1
  const left = knots[i],
    right = knots[i + 1],
    third = knots[i + k]
  const heliocentric: Vec3 = [0, 0, 0],
    velocity: Vec3 = [0, 0, 0]
  // The cubic fits both endpoint states. Add a linear polynomial times
  // f(t)=t²(1−t)², vanishing with its derivative at both ends, to fit the third.
  const f = t * t * (1 - t) * (1 - t)
  const df = 2 * t * (1 - t) * (1 - 2 * t)
  for (let j = 0; j < 3; j++) {
    const dp = right[j] - left[j]
    const v = h * left[j + 3],
      w = h * right[j + 3]
    const a = 3 * dp - 2 * v - w
    const b = v + w - 2 * dp
    const c = (third[j] - left[j] - k * (v + k * (a + k * b))) / 4 // f(k) = 4
    const d = (h * third[j + 3] - v - k * (2 * a + 3 * k * b) - 2 * k * (1 - k) * (1 - 2 * k) * c) / 4
    const corr = c + d * (t - k)
    heliocentric[j] = left[j] + (t * (v + t * (a + t * b)) + f * corr)
    velocity[j] = (v + t * (2 * a + 3 * t * b) + df * corr + f * d) / h
  }
  return { heliocentric, velocity, speed: Math.hypot(...velocity) }
}

/** Pass ephemeris(date).starAxes and, optionally, ephemeris(date).sun for reuse.
 * Never extrapolates across a trajectory boundary or outside the snapshot.
 */
export function visitorState(
  id: VisitorId,
  date: Date,
  starAxes: Axes,
  sun?: Vec3,
): VisitorState | undefined {
  const { start, end, stepDays } = visitors[id]
  const t0 = Date.parse(start)
  if (!Number.isFinite(+date) || +date < t0 || +date > Date.parse(end)) return
  const state = sample(id, (+date - t0) / (stepDays * 86400000))
  let [x, y, z] = state.heliocentric
  if (!sun) {
    const earth = HelioVector(Body.Earth, astronomicalTime(date))
    x -= earth.x * KM_PER_AU
    y -= earth.y * KM_PER_AU
    z -= earth.z * KM_PER_AU
  }
  const [a, b, c] = starAxes
  const position: Vec3 = [0, 0, 0]
  for (let j = 0; j < 3; j++) position[j] = x * a[j] + y * b[j] + z * c[j] + (sun?.[j] ?? 0)
  return { ...state, position }
}

/** Open, time-ordered heliocentric track in EQJ, km. Never join the endpoints. */
export function visitorPath(id: VisitorId): Vec3[] {
  const { knots, stepDays } = tables[id]
  const path: Vec3[] = []
  for (let i = 0; i < knots.length; i++) {
    const [x, y, z, vx, vy, vz] = knots[i]
    path.push([x, y, z])
    if (i + 1 === knots.length) break
    // At asteroid distances one raw interval can miss the orbit by 76,000 km.
    // Approximate the midpoint deviation |a|·Δt²/8 to subdivide high-curvature arcs.
    const next = knots[i + 1]
    const dv = Math.hypot(next[3] - vx, next[4] - vy, next[5] - vz)
    const segments = Math.ceil(Math.sqrt((dv * stepDays * 86400) / (8 * 250)))
    for (let j = 1; j < segments; j++) path.push(sample(id, i + j / segments).heliocentric)
  }
  return path
}
