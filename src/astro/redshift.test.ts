import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { loadRedshifts, redshiftSurvey } from './redshift'

const table = readFileSync('public/deep/redshift/2mrs.tsv', 'utf8')

afterEach(() => {
  vi.unstubAllGlobals()
})

it('preserves barycentric observations and projects the full positive-cz sample in J2000 axes', async () => {
  const request = vi.fn(async () => new Response(table))
  vi.stubGlobal('fetch', request)
  const galaxies = await loadRedshifts()
  expect(request).toHaveBeenCalledWith(import.meta.env.BASE_URL + 'deep/redshift/2mrs.tsv')
  expect(galaxies).toHaveLength(43507)
  expect(galaxies.length).toBe(redshiftSurvey.count)
  expect(galaxies.filter((g) => g.distanceMpc <= 300)).toHaveLength(42729)
  expect(galaxies.filter((g) => g.velocityError === null)).toHaveLength(787)
  expect(galaxies.some((g) => g.id === '00424433+4116074')).toBe(false) // M31 has cz = −300 km/s.
  const galaxy = galaxies.find((g) => g.id === '00473313-2517196')!
  expect(galaxy).toMatchObject({
    ra: 11.88806,
    dec: -25.2888,
    velocity: 243,
    velocityError: 2,
    source: 'N',
    reference: '2004AJ....128...16K',
    kMag: 3.815,
    kMagError: 0.016,
  })
  expect(galaxy.redshift).toBeCloseTo(0.0008105607513315095, 14)
  expect(galaxy.distanceMpc).toBeCloseTo(3.47142857142857, 12)
  const expected = [3.071427863102019, 0.6465829125870308, -1.4829287728821117]
  galaxy.position.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 11))
  expect(galaxies.at(-1)?.distanceMpc).toBeCloseTo(740.914285714, 8)
  const residuals = galaxies.map((g) => Math.abs(Math.hypot(...g.position) - g.velocity / 70))
  expect(Math.max(...residuals)).toBeLessThan(1e-12)
})

it('fails cleanly on unavailable, truncated, malformed, duplicated or unordered observations', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  await expect(loadRedshifts()).rejects.toThrow('2MRS HTTP 404')
  const [header, first, second] = table.split('\n', 3)
  for (const invalid of [
    table.slice(0, 200),
    table.replace(header, 'invalid'),
    table.replace('146.81441', '360'),
    table.replace('+67.91638', '-91'),
    table.replace('\t2\t2\tS', '\t-1\t2\tS'),
    table.replace(second, first),
    table.replace(first + '\n' + second, second + '\n' + first),
  ]) {
    fetch.mockResolvedValueOnce(new Response(invalid))
    await expect(loadRedshifts()).rejects.toThrow('2MRS')
  }
})
