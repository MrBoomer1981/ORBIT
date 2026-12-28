import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { ecfToEci, geodeticToEcf, gstime, sgp4, type OMMJsonObject } from 'satellite.js'
import { parseCatalog } from './catalog'
import { GP_HEADER, initRecord, propagateBatch } from './orbits'
import {
  createPropagationWorker,
  loadSatellites,
  refreshSatellites,
  satelliteFromOmm,
  satelliteFromTle,
  satelliteOrbit,
  satelliteState,
  type Satellite,
  type Vec3,
} from './satellites'

// Vallado et al., AIAA 2006-6753, SGP4-VER.TLE and TCPPVER.OUT, Appendices D/E.
const tle1 = '1 00005U 58002B   00179.78495062  .00000023  00000-0  28098-4 0  4753'
const tle2 = '2 00005  34.2682 348.7242 1859667 331.7664  19.3264 10.82419157413667'
const vanguard = satelliteFromTle('VANGUARD 1', tle1, tle2)
const deepSpace = satelliteFromTle(
  'NORAD 4632',
  '1 04632U 70093B   04031.91070959 -.00000084  00000-0  10000-3 0  9955',
  '2 04632  11.4628 273.1101 1450506 207.6000 143.9350  1.20231981 44145',
)
const vectors: [Satellite, number, number[], number[]][] = [
  [vanguard, 0, [7022.46529266, -1400.08296755, 0.03995155], [1.893841015, 6.405893759, 4.53480725]],
  [
    vanguard,
    360,
    [-7154.03120202, -3783.17682504, -3536.19412294],
    [4.741887409, -4.151817765, -2.093935425],
  ],
  [
    vanguard,
    720,
    [-7134.59340119, 6531.68641334, 3260.27186483],
    [-4.113793027, -2.911922039, -2.557327851],
  ],
  [
    deepSpace,
    0,
    [2334.11450085, -41920.44035349, -0.03867437],
    [2.826321032, -0.065091664, 0.570936053],
  ],
  [
    deepSpace,
    -5184,
    [-29020.02587128, 13819.84419063, -5713.33679183],
    [-1.76806839, -3.235371192, -0.395206135],
  ],
]

function error(a: Vec3, b: number[]) {
  return Math.hypot(a.x - b[0], a.y - b[1], a.z - b[2])
}

const files = ['active', 'debris'].map((group) => readFileSync('public/data/' + group + '.csv', 'utf8'))
const issLine = files[0].split('\n').find((row) => row.startsWith('ISS (ZARYA),'))!
const fields = issLine.split(',')
const omm = Object.fromEntries(GP_HEADER.split(',').map((k, i) => [k, fields[i]])) as OMMJsonObject
const iss = satelliteFromOmm(issLine)
const when = new Date('2026-12-19T09:20:06Z')

describe('SGP4', () => {
  for (const [sat, minutes, xyz, v] of vectors) {
    it('matches Vallado TEME for ' + sat.id + ' at ' + minutes + ' min', () => {
      const result = sgp4(initRecord(sat.elements), minutes)!
      expect(error(result.position, xyz)).toBeLessThan(1e-7)
      expect(error(result.velocity, v)).toBeLessThan(1e-8)
      // Public Date API is rounded to milliseconds (up to ~4 m in LEO).
      const date = new Date(Date.parse(sat.epoch) + minutes * 60_000)
      const state = satelliteState(sat, date)!
      expect(error(ecfToEci(state.position, gstime(date)), xyz)).toBeLessThan(0.005)
      expect(Math.abs(state.speedKmS - Math.hypot(...v))).toBeLessThan(0.00001)
    })
  }
  it('rejects a damaged TLE, invalid OMM fields and incompatible frames', () => {
    expect(() => satelliteFromTle('TEST', tle1, tle2.slice(0, -1) + '8')).toThrow()
    expect(() => satelliteFromOmm(issLine.replace('51.6317', ''))).toThrow()
    expect(() => satelliteFromOmm(issLine.replace('0.0006934', '1.1'))).toThrow()
    expect(() => satelliteFromOmm({ ...omm, EPOCH: '2026-02-31T12:00:00Z' })).toThrow()
    // @ts-expect-error Exercise runtime validation of an incompatible external message.
    expect(() => satelliteFromOmm({ ...omm, REF_FRAME: 'ICRF' })).toThrow(/TEME/)
  })
  it('normalizes CSV and JSON OMM, geodetic coordinates and the trajectory at the selected time', () => {
    const json = satelliteFromOmm({ ...omm, EPOCH: omm.EPOCH + 'Z' })
    const state = satelliteState(iss, when)!
    expect(satelliteState(json, when)).toEqual(state)
    expect(iss.id).toBe(25544)
    expect(iss.periodMin).toBeCloseTo(1440 / 15.49917851, 10)
    const fixed = geodeticToEcf({
      latitude: (state.latitude * Math.PI) / 180,
      longitude: (state.longitude * Math.PI) / 180,
      height: state.altitudeKm,
    })
    expect(error(fixed, Object.values(state.position))).toBeLessThan(1e-8)
    const orbit = satelliteOrbit(iss, when)
    expect(orbit.past.at(-1)).toEqual(state.position)
    expect(orbit.future[0]).toEqual(state.position)
    expect(orbit.past).toHaveLength(81)
    expect(orbit.future.at(-1)).not.toEqual(orbit.past[0])
    const positions = propagateBatch([initRecord(iss.elements), initRecord(vanguard.elements)], +when)
    expect(Array.from(positions.slice(0, 3))).toEqual(Object.values(state.position))
    expect(positions.slice(3).every(Number.isNaN)).toBe(true)
  })
  it('labels predictions, warns about stale elements and suppresses extrapolations outside the window', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(+when)
    try {
      expect(satelliteState(iss, when)?.status).toBe('Calculated')
      expect(satelliteState(iss, new Date(+when + 5000))?.status).toBe('Predicted')
      expect(satelliteState(iss, new Date(+when + 4 * 86400000))).toMatchObject({
        status: 'Stale',
        dataType: 'Predicted',
        stale: true,
      })
      expect(satelliteState(iss, new Date(+when + 15 * 86400000))).toBeNull()
      expect(satelliteOrbit(iss, new Date('1900-01-01'))).toEqual({ past: [], future: [] })
    } finally {
      clock.mockRestore()
    }
  })
})

describe('GP catalog', () => {
  it('indexes real bundled data and propagates at least 20,000 distinct objects', async () => {
    const fetch = vi.fn(async (path: string) => new Response(files[path.endsWith('active.csv') ? 0 : 1]))
    vi.stubGlobal('fetch', fetch)
    try {
      const catalog = await loadSatellites()
      expect(catalog.origin).toBe('bundled')
      expect(fetch).toHaveBeenCalledTimes(2)
      const sats = catalog.satellites
      expect(new Set(sats.map((s) => s.id)).size).toBe(27289)
      expect(sats.some((s) => s.id > 99999)).toBe(true)
      const records = sats.map((s) => initRecord(s.elements))
      const results = propagateBatch(records, +when)
      expect(results.filter(Number.isFinite).length / 3).toBeGreaterThanOrEqual(20000)
      if (process.env.ORBIT_BENCH) {
        for (let i = 0; i < 10; i++) propagateBatch(records, +when + i * 1000)
        const times = Array.from({ length: 60 }, (_, i) => {
          const start = performance.now()
          propagateBatch(records, +when + (i + 10) * 1000)
          return performance.now() - start
        }).sort((a, b) => a - b)
        console.log({
          records: records.length,
          valid: results.filter(Number.isFinite).length / 3,
          medianMs: (times[29] + times[30]) / 2,
          p95Ms: times[56],
        })
      }
    } finally {
      vi.unstubAllGlobals()
    }
  }, 15_000)
  it('rejects partial or malformed data and keeps the previous catalog on a network failure', async () => {
    await expect(parseCatalog(['<html>error</html>', files[1]])).rejects.toThrow()
    await expect(parseCatalog([files[0]])).rejects.toThrow()
    const previous = { satellites: [iss], updatedAt: '2021-01-01T00:00:00Z', origin: 'cache' as const }
    const fail = vi.fn(async () => {
      throw new Error('offline')
    })
    await expect(refreshSatellites(previous, fail)).rejects.toThrow('offline')
    expect(await refreshSatellites(previous, fail)).toBe(previous)
    expect(fail).toHaveBeenCalledOnce()
  })
  it('coalesces requests in a busy worker and ignores messages after disposal', () => {
    const stub = { postMessage: vi.fn(), terminate: vi.fn(), onmessage: vi.fn() }
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          return stub
        }
      },
    )
    try {
      const callback = vi.fn()
      const worker = createPropagationWorker([iss], callback)
      worker.update(1)
      worker.update(2)
      worker.update(3)
      stub.onmessage({ data: { positions: new Float64Array(3), unixMs: 1 } })
      expect(stub.postMessage.mock.calls.slice(1)).toEqual([[1], [3]])
      worker.dispose()
      stub.onmessage({ data: { positions: new Float64Array(3), unixMs: 3 } })
      expect(stub.terminate).toHaveBeenCalledOnce()
      expect(callback).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
