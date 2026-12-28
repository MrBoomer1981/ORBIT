import { describe, expect, it } from 'vitest'
import { Matrix4, Vector3 } from 'three'
import type { Axes, Vec3 } from '../astro'
import { angles, basis, direction, EARTH, POLAR, vector, xyz } from './coordinates'

const ecefAxes: Axes = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]

describe('Earth-fixed coordinates in the Three.js scene', () => {
  it('maps Greenwich to +X, 90° east to −Z and the north pole to +Y', () => {
    const [greenwich, east, north] = ecefAxes.map(vector)
    expect(greenwich.equals(new Vector3(1, 0, 0))).toBe(true)
    expect(east.equals(new Vector3(0, 0, -1))).toBe(true)
    expect(north.equals(new Vector3(0, 1, 0))).toBe(true)
    expect(greenwich.clone().cross(east).equals(north)).toBe(true)
    expect(direction(Math.PI / 2, 0).distanceTo(east)).toBeLessThan(1e-14)
    expect(direction(0, Math.PI / 2).distanceTo(north)).toBeLessThan(1e-14)
  })

  it('preserves kilometres and treats object and tuple inputs consistently', () => {
    const position: Vec3 = [-1801.582230854729, -6067.679592571674, 2471.332409712348]
    const [x, y, z] = position
    expect(vector(position).equals(xyz({ x, y, z }))).toBe(true)
    expect(vector(position).length()).toBeCloseTo(Math.hypot(x, y, z), 10)
    expect(vector([EARTH, 0, 0]).x).toBeCloseTo(6378.137, 6)
    expect(vector([0, 0, POLAR]).y).toBeCloseTo(6356.752314, 6)
  })

  it('recovers geocentric angles in radians on both sides of the date line', () => {
    for (const [lon, lat] of [
      [0, 0],
      [1.3, -0.6],
      [-2.4, 0.9],
      [Math.PI - 1e-6, 0.1],
      [-Math.PI + 1e-6, -0.1],
    ]) {
      const unit = direction(lon, lat)
      expect(unit.length()).toBeCloseTo(1, 14)
      const actual = angles(unit.multiplyScalar(40_000))
      expect(actual.lon).toBeCloseTo(lon, 13)
      expect(actual.lat).toBeCloseTo(lat, 13)
    }
  })

  it('converts an oriented basis with the same axis conventions on both sides', () => {
    expect(basis(ecefAxes).equals(new Matrix4())).toBe(true)
    const rotated: Axes = [
      [0.6, 0.8, 0],
      [0, 0, 1],
      [0.8, -0.6, 0],
    ]
    const matrix = basis(rotated)
    expect(matrix.determinant()).toBeCloseTo(1, 14)
    ecefAxes.forEach((axis, i) => {
      const mapped = vector(axis).applyMatrix4(matrix)
      expect(mapped.distanceTo(vector(rotated[i]))).toBeLessThan(1e-14)
    })
  })
})
