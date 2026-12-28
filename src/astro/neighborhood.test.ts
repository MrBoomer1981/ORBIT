import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { decodeNeighborhood } from './neighborhood'
import { proxima } from './star-names'

it('keeps Proxima and both Alpha Centauri components distinct in the J2016.0 frame', () => {
  const rows = decodeNeighborhood(JSON.parse(readFileSync('public/stars/neighborhood.json', 'utf8')))
  const positions = new Map(rows.map(({ id, position }) => [id, position]))
  const p = positions.get(proxima)!
  // Gaia DR3 J2016 coordinates from the reference row in gaia.test.ts.
  expect(Math.hypot(...p)).toBeCloseTo(1000 / 768.0665391873573, 6)
  expect((Math.atan2(p[1], p[0]) * 180) / Math.PI + 360).toBeCloseTo(217.39232147, 7)
  expect((Math.asin(p[2] / Math.hypot(...p)) * 180) / Math.PI).toBeCloseTo(-62.67607512, 7)
  const a = positions.get('hyg-71456')!
  const b = positions.get('hyg-71453')!
  expect(a[0]).toBeCloseTo(-0.49531852, 7)
  expect(Math.hypot(...a.map((x, i) => x - b[i]))).toBeCloseTo(0.0001233, 6)
})
