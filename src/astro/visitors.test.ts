import { describe, it, expect } from 'vitest'
import { ephemeris, type Vec3 } from './index'
import { visitors, visitorPath, visitorState, type VisitorId } from './visitors'
import checks from './fixtures/visitors-reference.json'

const ids = Object.keys(visitors) as VisitorId[]
const instant = new Date('2026-12-19T10:00:00Z')
const { starAxes, sun } = ephemeris(instant)
const dist = (a: Vec3, b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

describe.each(ids)('Horizons · %s', (id) => {
  const { start, end, stepDays } = visitors[id]
  const begin = Date.parse(start),
    stop = Date.parse(end)
  const step = stepDays * 86400000
  it('uses the same Sun as the rendering ephemeris and rotates EQJ axes as columns', () => {
    const s = visitorState(id, instant, starAxes, sun)!
    const direct = visitorState(id, instant, starAxes)!
    expect(dist(s.position, direct.position)).toBeLessThan(0.00002)
    const v = s.position.map((p, j) => p - sun[j])
    const original = starAxes.map((axis) => axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2])
    expect(dist(s.heliocentric, original)).toBeLessThan(0.0001)
    expect(s.speed).toBeGreaterThan(0)
    expect(s.speed).toBeCloseTo(Math.hypot(...s.velocity), 12)
  })
  it('uses inclusive endpoints with no extrapolation, even by one millisecond', () => {
    const track = visitorPath(id)
    expect(track.length).toBeGreaterThanOrEqual((stop - begin) / step + 1)
    expect(track.every((p) => p.every(Number.isFinite))).toBe(true)
    for (const [ms, p] of [
      [begin, track[0]],
      [stop, track.at(-1)!],
    ] as const) {
      const date = new Date(ms)
      const e = ephemeris(date)
      const s = visitorState(id, date, e.starAxes, e.sun)!
      expect(dist(s.heliocentric, p)).toBeLessThan(0.00001)
    }
    for (const ms of [begin - 1, stop + 1, NaN])
      expect(visitorState(id, new Date(ms), starAxes, sun)).toBeUndefined()
    expect(dist(track[0], track.at(-1)!)).toBeGreaterThan(1000)
  })
  it('agrees with original JPL positions and velocities withheld at every interval midpoint', () => {
    let positionKm = 0,
      velocityKmS = 0
    const ref = checks[id]
    expect(ref).toHaveLength((stop - begin) / step)
    for (let i = 0; i < ref.length; i++) {
      const date = new Date(begin + (i + 0.5) * step)
      const e = ephemeris(date)
      const s = visitorState(id, date, e.starAxes, e.sun)!
      positionKm = Math.max(positionKm, dist(s.heliocentric, ref[i]))
      velocityKmS = Math.max(velocityKmS, dist(s.velocity, ref[i].slice(3)))
    }
    if (process.env.ORBIT_BENCH) console.log(id, ref.length, positionKm, velocityKmS)
    expect(positionKm).toBeLessThan(0.1)
    expect(velocityKmS).toBeLessThan(0.000001)
  })
})
