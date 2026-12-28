import { Rotation_GAL_EQJ } from 'astronomy-engine'
import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { fieldOutline, galacticCoordinates, hammer } from './sky-locator'

describe('Galactic sky locator', () => {
  it('places Sagittarius A* near the center and Andromeda below the plane on the left', () => {
    const center = galacticCoordinates({ ra: 266.41683, dec: -29.00781 })
    expect(Math.abs(hammer(center.longitude, center.latitude).l)).toBeLessThan(0.1)
    expect(Math.abs(center.latitude)).toBeLessThan(0.1)
    const m31 = galacticCoordinates({ ra: 10.68471, dec: 41.26875 })
    expect(m31.longitude).toBeCloseTo(121.17, 1)
    expect(m31.latitude).toBeCloseTo(-21.57, 1)
    const point = hammer(m31.longitude, m31.latitude)
    expect(point.x).toBeLessThan(0)
    expect(point.y).toBeGreaterThan(0)
  })

  it('maps both poles and the anticenter seam to the edge of the Hammer ellipse', () => {
    expect(hammer(0, 0).x).toBeCloseTo(0)
    expect(hammer(0, 90).y).toBeCloseTo(-1)
    expect(hammer(90, -90).y).toBeCloseTo(1)
    for (const latitude of [-75, -30, 0, 45, 80]) {
      const west = hammer(-180, latitude)
      const east = hammer(180, latitude)
      expect(west.x).toBeCloseTo(-east.x, 12)
      expect(west.y).toBeCloseTo(east.y, 12)
      expect(Math.hypot(west.x, west.y)).toBeCloseTo(1, 12)
      expect(hammer(180.00001, latitude).x).toBeCloseTo(west.x, 6)
    }
  })
})

function frame(anticenter: boolean) {
  const [x, , z] = Rotation_GAL_EQJ().rot
  const direction = new Vector3().fromArray(x).multiplyScalar(anticenter ? -1 : 1)
  const north = new Vector3().fromArray(z)
  const camera = new PerspectiveCamera(20, 1.5, 0.1, 1e6)
  const sky = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.78)
  camera.quaternion
    .setFromRotationMatrix(new Matrix4().lookAt(new Vector3(), direction, north))
    .premultiply(sky)
  return { camera, sky }
}

describe('Live field outline', () => {
  it('tracks the camera field of view, sky rotation and asymmetric lens shift', () => {
    const { camera, sky } = frame(false)
    const outline = fieldOutline(camera, sky)
    expect(outline.at(-1)).toEqual(outline[0])
    expect(outline.some((p) => p.gap)).toBe(false)
    expect(Math.min(...outline.map((p) => p.y))).toBeCloseTo(hammer(0, 10).y, 6)
    camera.fov = 2
    camera.updateProjectionMatrix()
    const narrow = fieldOutline(camera, sky)
    expect(Math.min(...narrow.map((p) => p.y))).toBeCloseTo(hammer(0, 1).y, 6)
    camera.projectionMatrix.elements[8] = -0.15
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    const shifted = fieldOutline(camera, sky)
    expect(shifted.every((p, i) => p.x < narrow[i].x)).toBe(true)
  })

  it('splits the two edges crossing longitude 180° without drawing across the map', () => {
    const { camera, sky } = frame(true)
    const outline = fieldOutline(camera, sky)
    expect(outline.filter((p) => p.gap)).toHaveLength(2)
    for (let i = 1; i < outline.length; i++) {
      const jump = Math.abs(outline[i].x - outline[i - 1].x)
      expect(outline[i].gap).toBe(jump > 1)
    }
  })
})
