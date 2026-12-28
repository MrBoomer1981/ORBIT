import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ephemeris, solarVisibility, type Vec3 } from './index'
import { starsAt } from './stars'
import { astronomicalTime } from './time'

// JPL Horizons DE441, 500@399, VECTORS, ICRF, UT, km, NONE.
// Retrieved 2026-12-19. See docs/astronomy.md for the request parameters.
const reference: { utc: string; sun: Vec3; moon: Vec3 }[] = [
  {
    utc: '2000-01-01T12:00:00Z',
    sun: [2.650094598710609e7, -1.327570952487192e8, -5.755657884032085e7],
    moon: [-2.915670760779644e5, -2.667595825881826e5, -7.612182661145244e4],
  },
  {
    utc: '2024-04-08T18:00:00Z',
    sun: [1.416139221747265e8, 4.487716214754935e7, 1.945277248834027e7],
    moon: [3.404871697170317e5, 1.05806684392275e5, 4.811748506360468e4],
  },
  {
    utc: '2026-12-19T00:00:00Z',
    sun: [-8.455308927531058e6, -1.348323440774206e8, -5.84465294591957e7],
    moon: [3.598652455247951e5, 9.56670621053947e4, 7.209836750410174e4],
  },
]

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (v: Vec3) => Math.hypot(...v)

describe('Geometric ephemerides', () => {
  it('handles the TT epoch and the 2016 leap second independently of UT1', () => {
    const epoch = astronomicalTime(new Date('2000-01-01T11:58:55.816Z'))
    expect(epoch.tt).toBeCloseTo(0, 12)
    const a = astronomicalTime(new Date('2016-12-31T23:59:59Z'))
    const b = astronomicalTime(new Date('2017-01-01T00:00:00Z'))
    expect((b.tt - a.tt) * 86400).toBeCloseTo(2, 6)
  })

  it.each(reference)('agrees with Horizons at $utc', (fixture) => {
    const state = ephemeris(new Date(fixture.utc))
    for (const body of ['sun', 'moon'] as const) {
      // Bring the ECEF vector back into the celestial basis for comparison.
      const actual = state.starAxes.map((axis) => dot(axis, state[body])) as Vec3
      const expected = fixture[body]
      const error = Math.hypot(...actual.map((n, i) => n - expected[i]!))
      const angle = Math.acos(dot(actual, expected) / (norm(actual) * norm(expected)))
      expect(error).toBeLessThan(body === 'sun' ? 3000 : 20)
      expect((angle * 648000) / Math.PI).toBeLessThan(5)
    }
  })

  it.each([
    ['2024-01-01T00:00:00Z', 0.041, -4.685],
    ['2024-04-08T18:00:00Z', 1.946, -0.438],
    ['2024-05-25T12:00:00Z', -5.255, 6.385],
  ] as const)('matches NASA SVS 5187 lunar libration at %s', (utc, lon, lat) => {
    const {
      moon,
      moonAxes: [x, y, z],
    } = ephemeris(new Date(utc))
    const longitude = (Math.atan2(-dot(y, moon), -dot(x, moon)) * 180) / Math.PI
    const latitude = (Math.asin(-dot(z, moon) / norm(moon)) * 180) / Math.PI
    expect(Math.abs(longitude - lon)).toBeLessThan(0.05)
    expect(Math.abs(latitude - lat)).toBeLessThan(0.05)
  })

  it('rejects invalid time', () => {
    expect(() => ephemeris(new Date(NaN))).toThrow(RangeError)
  })
})

describe('Solar disk visibility', () => {
  it('reproduces totality at the NASA GSFC center line on 2024-04-08', () => {
    const { sun, moon } = ephemeris(new Date('2024-04-08T18:00:00Z'))
    // WGS84 ECEF km for 20°19.2′N 108°45.8′W and for 31°N 100°W.
    const center: Vec3 = [-1924.692391, -5665.629017, 2200.952343]
    const outside: Vec3 = [-950.201293, -5388.859318, 3265.893517]
    expect(solarVisibility(center, sun)).toBe(1)
    expect(solarVisibility(center, sun, moon)).toBe(0)
    const partial = solarVisibility(outside, sun, moon)
    expect(partial).toBeGreaterThan(0)
    expect(partial).toBeLessThan(1)
  })

  it('distinguishes umbra, penumbra, annular eclipse and full sunlight', () => {
    const sun: Vec3 = [149597870.7, 0, 0]
    expect(solarVisibility([-6800, 0, 0], sun)).toBe(0)
    expect(solarVisibility([-6800, 6378.137, 0], sun)).toBeCloseTo(0.5, 1)
    expect(solarVisibility([6800, 0, 0], sun, [408000, 0, 0])).toBeCloseTo(0.13, 1)
    expect(solarVisibility([6800, 0, 0], sun)).toBe(1)
  })
})

describe('HYG v4.1', () => {
  it('loads unique stars and applies space motion to the J2000 positions', () => {
    const rows = JSON.parse(readFileSync('public/stars/hyg-v41.json', 'utf8'))
    const stars = starsAt(rows, new Date('2000-01-01T12:00:00Z'))
    expect(stars).toHaveLength(28495)
    expect(new Set(stars.map((s) => s.id)).size).toBe(stars.length)
    expect(stars.every((s) => Math.abs(norm(s.direction) - 1) < 1e-12)).toBe(true)
    expect(stars.filter((s) => s.bv === null)).toHaveLength(88)
    const sirius = stars[0]!
    expect(sirius).toMatchObject({ id: 32263, magnitude: -1.44, bv: 0.009 })
    const [x, y, z] = sirius.direction
    expect((Math.atan2(y, x) * 12) / Math.PI).toBeCloseTo(6.752481, 5)
    expect((Math.asin(z) * 180) / Math.PI).toBeCloseTo(-16.716116, 4)
    const future = starsAt([rows[0]], new Date('2025-01-01T12:00:00Z'))[0]!
    expect(future.direction[2]).toBeLessThan(z)
  })

  it('rejects malformed or missing data', () => {
    expect(() => starsAt([], new Date())).toThrow()
    expect(() => starsAt([[0, 1, 2]], new Date())).toThrow()
  })
})
