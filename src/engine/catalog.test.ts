import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { Repository } from './catalog'
import * as science from '../science/satellites'
import { initRecord, propagateBatch } from '../science/orbits'

const line = readFileSync('public/data/active.csv', 'utf8')
  .split('\n')
  .find((s) => s.startsWith('ISS (ZARYA),'))!
const iss = science.satelliteFromOmm(line)
const epoch = Date.parse('2026-12-19T09:20:06Z')

async function playback() {
  vi.stubGlobal('window', {})
  const record = initRecord(iss.elements)
  const sample = (t: number) => propagateBatch([record], t)
  const requests: number[] = []
  let finish: (() => void) | undefined
  const positions = vi.fn((points: Float64Array) => {
    view.count = Number.isFinite(points[0]) ? 1 : 0
  })
  const view = {
    layer: { satellites: true },
    cinematic: false,
    setCatalog: vi.fn(),
    count: 0,
    positions,
  }
  vi.spyOn(science, 'loadSatellites').mockResolvedValue({
    origin: 'bundled',
    updatedAt: new Date(epoch).toISOString(),
    satellites: [iss],
  })
  vi.spyOn(science, 'createPropagationWorker').mockImplementation((_list, done) => ({
    dispose() {},
    update(t) {
      requests.push(t)
      finish = () => done(sample(t), t)
    },
  }))
  const repo = new Repository(view as unknown as ConstructorParameters<typeof Repository>[0])
  await repo.start()
  return {
    repo,
    view,
    sample,
    requests,
    complete() {
      finish?.()
      finish = undefined
    },
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each([1, -1, 30, -30, 60, -60])(
  'tracks SGP4 at %i× without lag across grid boundaries',
  async (rate) => {
    const { repo, view, sample, requests, complete } = await playback()
    const step = Math.max(2000, Math.abs(rate) * 150)
    const anchor = Math.floor(epoch / step) * step
    for (let i = 0; i < 50; i++) {
      const t = anchor + (Math.sign(rate) * (i + 1) * step) / 10
      repo.tick(t, 0, rate)
      if (i >= 3) {
        expect(view.count).toBe(1)
        const actual = view.positions.mock.lastCall![0]
        const expected = sample(t)
        const km = Math.hypot(...actual.map((x, j) => x - expected[j]))
        expect(km).toBeLessThan(0.002)
      }
      complete()
    }
    expect(requests.length).toBeLessThan(10)
  },
)

it('rejects late frames while suspended and samples a pause exactly once', async () => {
  const { repo, view, sample, requests, complete } = await playback()
  repo.tick(epoch, 0, 1)
  repo.tick(epoch, 1, -600)
  complete()
  expect(repo.suspended).toBe(true)
  expect(view.count).toBe(0)
  expect(view.positions).not.toHaveBeenCalled()
  const pause = epoch + 12345
  repo.tick(pause, 2, 0)
  complete()
  for (let i = 3; i < 30; i++) repo.tick(pause, i, 0)
  expect(repo.suspended).toBe(false)
  expect(requests).toHaveLength(2)
  expect(requests.at(-1)).toBe(pause)
  expect(view.positions).toHaveBeenCalledExactlyOnceWith(sample(pause))
  repo.tick(pause, 30, 61)
  expect(view.count).toBe(0)
  repo.tick(pause, 31, 0)
  expect(view.count).toBe(1)
})

it('waits for the newest paused time while an older sample is in flight', async () => {
  const { repo, view, sample, requests, complete } = await playback()
  const paused = epoch + 1567
  repo.tick(epoch, 0, 60)
  repo.tick(paused - 1, 10, 0)
  repo.tick(paused, 20, 0)
  complete()
  repo.tick(paused, 30, 0)
  expect(view.count).toBe(0)
  expect(requests).toHaveLength(2)
  expect(requests[1]).toBe(paused)
  complete()
  repo.tick(paused, 40, 0)
  repo.tick(paused, 50, 0)
  expect(view.positions).toHaveBeenCalledExactlyOnceWith(sample(paused))
  expect(requests).toHaveLength(2)
})

it('reuses an exact sample on pause, then hides old positions on a large seek', async () => {
  const { repo, view, sample, requests, complete } = await playback()
  repo.tick(epoch, 0, 1)
  complete()
  repo.tick(epoch, 1, 0)
  expect(view.positions).toHaveBeenCalledExactlyOnceWith(sample(epoch))
  expect(requests).toEqual([epoch])
  const later = epoch + 86400000
  repo.tick(later, 2, 0)
  expect(view.count).toBe(0)
  expect(requests).toEqual([epoch, later])
  complete()
  repo.tick(later, 3, 0)
  expect(view.positions).toHaveBeenLastCalledWith(sample(later))
})

it('never interpolates invalid SGP4 positions beyond the epoch window', async () => {
  const { repo, view, complete } = await playback()
  const distant = epoch + 20 * 86400000
  for (let i = 0; i < 5; i++) {
    repo.tick(distant + i * 20, 20 * i, 1)
    complete()
  }
  expect(view.count).toBe(0)
  expect(view.positions.mock.lastCall![0].every(Number.isNaN)).toBe(true)
})
