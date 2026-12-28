import { Vector3 } from 'three'
import { expect, it } from 'vitest'
import { galacticToLocal, localToGalactic } from './galactic-frame'

it('keeps the Sun, Galactic center and north pole aligned with the equatorial atlas', () => {
  const sun = localToGalactic(new Vector3())
  expect(sun.toArray()).toEqual([-8200, 0, 0])
  const center = galacticToLocal(new Vector3())
  expect(center.length()).toBeCloseTo(8200, 9)

  // Gaia DR3 Eq. 4.62 in the atlas (x, z, −y) convention. The EQJ and ICRS
  // definitions differ by a few arcseconds. See docs/milky-way.md.
  const tolerance = (10 * Math.PI) / (180 * 3600)
  const icrsCenter = new Vector3(-0.05487556, -0.48383502, 0.87343709)
  const icrsNorth = new Vector3(-0.86766615, 0.45598378, 0.19807637)
  const north = galacticToLocal(sun.clone().setZ(1))
  expect(center.angleTo(icrsCenter)).toBeLessThan(tolerance)
  expect(north.angleTo(icrsNorth)).toBeLessThan(tolerance)
  const offset = new Vector3(15, 5, -12)
  expect(galacticToLocal(localToGalactic(offset)).distanceTo(offset)).toBeLessThan(1e-10)
})
