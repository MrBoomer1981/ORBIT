import { Line, Scene, Texture, TextureLoader, Vector3 } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ephemeris } from '../astro'
import { eclipticAxes, planets, type PlanetId } from '../astro/planets'
import { visitors } from '../astro/visitors'
import { galilean, majorIds, type Overview } from '../engine/destinations'
import { Flight } from './camera'
import { vector } from './coordinates'
import { diskPixels, diskThreshold, pointWeight, Worlds } from './worlds'

beforeEach(() => {
  vi.stubGlobal('innerWidth', 1920)
  vi.stubGlobal('innerHeight', 1080)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function model() {
  const scene = new Scene()
  const worlds = new Worlds(scene)
  const flight = new Flight(new Vector3(1, 0, 0))
  function draw(view: Overview, date: Date) {
    const eph = ephemeris(date)
    worlds.update(date, eph)
    const center = worlds.position(view)!
    const frame = worlds.reference(view)
    flight.move(view, center, 0, vector(eph.sun), frame, true)
    flight.update(0, center, false, frame)
    if (view === 'jovian') worlds.bodies.get('jupiter')!.params.atlas.value = new Texture()
    worlds.render(date, flight, true, true, true, 1)
    scene.updateMatrixWorld(true)
    const lines = scene.children.filter((o): o is Line => o instanceof Line && o.visible)
    return { lines, eph }
  }
  return { scene, worlds, flight, draw }
}

// Recover the ECEF point seen by the renderer, including the floating camera origin.
function endpoint(line: Line, eye: Vector3, last = false) {
  const positions = line.geometry.getAttribute('position')
  return new Vector3()
    .fromBufferAttribute(positions, last ? positions.count - 1 : 0)
    .applyMatrix4(line.matrixWorld)
    .add(eye)
}

describe('Solar system coordinate integration', () => {
  it('orients the lunar overview on the instantaneous geocentric orbit', () => {
    const { worlds, flight, draw } = model()
    for (const date of [new Date('2024-04-08T18:00Z'), new Date('2026-12-19T10:06:35Z')]) {
      const { lines, eph } = draw('lunar', date)
      expect(lines).toHaveLength(1)
      expect(flight.center.length()).toBe(0)
      const moon = vector(eph.moon)
      expect(endpoint(lines[0], flight.eye).distanceTo(moon)).toBeLessThan(0.03)
      const normal = new Vector3(0, 1, 0).applyQuaternion(worlds.reference('lunar'))
      expect(Math.abs(normal.dot(moon.normalize()))).toBeLessThan(1e-6)
      const v = lines[0].geometry.getAttribute('position')
      const next = new Vector3()
        .fromBufferAttribute(v, 1)
        .applyMatrix4(lines[0].matrixWorld)
        .add(flight.eye)
      expect(normal.dot(moon.cross(next).normalize())).toBeGreaterThan(0.99999)
    }
  })

  it('identifies the first occluding surface even if the body mesh is unloaded', () => {
    const date = new Date('2026-12-19T10:06:35Z')
    const { worlds } = model()
    worlds.update(date, ephemeris(date))
    const moon = worlds.position('moon')!
    const farSide = moon.clone().setLength(-7000)
    expect(worlds.occluder(farSide, moon)).toBe('earth')
    expect(worlds.occluder(farSide, new Vector3())).toBeUndefined()
    expect(worlds.occluder(moon.clone().multiplyScalar(2), new Vector3())).toBe('moon')
    const jupiter = worlds.position('jupiter')!
    const europa = worlds.position('europa')!
    const eye = jupiter.clone().lerp(europa, -1)
    expect(worlds.occluder(eye, europa)).toBe('jupiter')
    expect(worlds.occluder(eye, jupiter.clone())).toBeUndefined()
    expect(worlds.occluder(eye, eye)).toBeUndefined()
    // At Jupiter's poles the equatorial radius would spuriously block the ray.
    const rotation = worlds.bodies.get('jupiter')!.frame.quaternion
    const point = (z: number) => new Vector3(0, 68000, z).applyQuaternion(rotation).add(jupiter)
    expect(worlds.occluder(point(-2e5), point(2e5))).toBeUndefined()
  })

  it('crossfades local and planetary orbits in both directions without changing focus', () => {
    const date = new Date('2026-12-19T10:06:35Z')
    const { scene, worlds, flight } = model()
    worlds.update(date, ephemeris(date))
    function weights(center: Vector3, distance: number, show = true) {
      flight.eye.copy(center).add(new Vector3(0, distance, 0))
      worlds.render(date, flight, show, true, true, 1)
      return scene.children
        .filter((obj) => obj instanceof Line && obj.visible)
        .map((obj) => (obj as Line).material)
        .map((material) => (Array.isArray(material) ? 0 : material.opacity))
    }
    flight.focus = 25544
    const earth = worlds.position('earth')!
    expect(weights(earth, 10000)).toHaveLength(0)
    const inBetween = weights(earth, 80000)
    expect(inBetween[0]).toBeGreaterThan(0)
    expect(inBetween[0]).toBeLessThan(weights(earth, 1e6)[0])
    expect(weights(earth, 1e7)).toHaveLength(1 + majorIds.length)
    expect(weights(earth, 1e10)).toHaveLength(majorIds.length)
    expect(weights(earth, 80000)).toEqual(inBetween)
    flight.focus = 'europa'
    const europa = worlds.position('europa')!
    expect(weights(europa, 8000)).toHaveLength(0)
    expect(weights(europa, 3e6)).toHaveLength(galilean.length)
    expect(weights(europa, 3e7)).toHaveLength(galilean.length + majorIds.length)
    expect(weights(europa, 1e10)).toHaveLength(majorIds.length)
    expect(weights(europa, 3e6, false)).toHaveLength(0)
    expect(weights(europa, 3e6)).toHaveLength(galilean.length)
  })

  it.each(['system', 'jovian'] as const)(
    'anchors %s paths at the parent and starts each at the displayed body',
    (view) => {
      const { worlds, flight, draw } = model()
      const ids = view === 'jovian' ? galilean : majorIds
      for (const date of [new Date('2024-04-08T18:00Z'), new Date('2026-12-19T00:00Z')]) {
        const { lines, eph } = draw(view, date)
        const parent = vector(view === 'jovian' ? worlds.states.jupiter.position : eph.sun)
        expect(lines).toHaveLength(ids.length)
        expect(flight.center.distanceTo(parent)).toBeLessThan(1e-6)
        const starts = lines.map((line) => {
          expect(line.position.clone().add(flight.eye).distanceTo(parent)).toBeLessThan(1e-5)
          return endpoint(line, flight.eye)
        })
        for (const id of ids) {
          const p = id === 'earth' ? new Vector3() : worlds.position(id)!
          const miss = Math.min(...starts.map((start) => start.distanceTo(p)))
          // Geometry is Float32 in local km, so error scales with orbital radius.
          expect(miss / p.distanceTo(parent), id).toBeLessThan(1e-7)
        }
      }
    },
  )

  it('rotates the ecliptic, Jovian camera and local shadow casters with the scene', () => {
    const { worlds, flight, draw } = model()
    for (const date of [new Date('2026-12-19T00:00Z'), new Date('2026-12-19T06:00Z')]) {
      const { eph } = draw('jovian', date)
      const north = new Vector3(0, 1, 0)
      const ecliptic = north.clone().applyQuaternion(worlds.reference('system'))
      const eqj = eph.starAxes.map((axis) => ecliptic.dot(vector(axis)))
      expect(new Vector3(...eqj).distanceTo(new Vector3(...eclipticAxes[2]))).toBeLessThan(1e-12)
      expect(flight.camera.up.distanceTo(vector(worlds.states.jupiter.axes[2]))).toBeLessThan(1e-12)
      const jupiter = worlds.bodies.get('jupiter')!
      expect(jupiter.frame.visible).toBe(true)
      for (const [i, id] of galilean.entries()) {
        const { x, y, z } = jupiter.params.blockers.value[i]
        const shadow = new Vector3(x, y, z).applyMatrix4(jupiter.frame.matrixWorld).add(flight.eye)
        expect(shadow.distanceTo(worlds.position(id)!)).toBeLessThan(1e-6)
        const frame = worlds.bodies.get(id)!.frame
        const east = new Vector3(0, 0, -1).applyQuaternion(frame.quaternion)
        expect(east.distanceTo(vector(worlds.states[id].axes[1]))).toBeLessThan(1e-12)
      }
    }
  })

  it('aligns the open Voyager track with its endpoints and drops the mission outside coverage', () => {
    const { worlds, flight, draw } = model()
    const { start, end } = visitors.voyager1
    for (const date of [new Date(start), new Date(end)]) {
      const { lines, eph } = draw('reach', date)
      const position = worlds.position('voyager1')!
      const miss = Math.min(
        ...lines.map((line) =>
          endpoint(line, flight.eye, +date === Date.parse(end)).distanceTo(position),
        ),
      )
      expect(miss / position.distanceTo(vector(eph.sun))).toBeLessThan(1e-7)
    }
    const { lines } = draw('reach', new Date(Date.parse(end) + 1))
    expect(worlds.position('voyager1')).toBeUndefined()
    expect(lines).toHaveLength(majorIds.length)
  })
})

describe('Planet rendering while maps load', () => {
  const date = new Date('2026-12-19T10:06:35Z')
  function pending() {
    const { worlds, flight } = model()
    worlds.update(date, ephemeris(date))
    const load = vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture())
    const resolve = async (path: string) => {
      const request = load.mock.calls.find(([url]) => url.endsWith(path))
      expect(request, path).toBeDefined()
      request![1]!(new Texture())
      await Promise.resolve()
    }
    const observe = (id: PlanetId, pixels: number) => {
      const body = worlds.bodies.get(id)!
      const distance = diskPixels(planets[id].radius, 1, flight.camera.fov) / pixels
      flight.focus = id
      flight.eye.copy(body.position).add(new Vector3(0, distance, 0))
      worlds.render(date, flight, false, true, true, 1)
      return body
    }
    return { worlds, flight, load, resolve, observe }
  }
  it('retains the same center through point, shaded disk, preview and full map', async () => {
    const { flight, observe, resolve } = pending()
    for (const pixels of [0.1, 0.61, 2, 4, 17, 100, 4, 2, 0.61, 0.1]) {
      const body = observe('mars', pixels)
      expect(body.frame.visible).toBe(pixels > diskThreshold)
      if (body.frame.visible)
        expect(body.frame.position.clone().add(flight.eye).distanceTo(body.position)).toBeLessThan(1e-4)
      else expect(pointWeight(pixels)).toBe(1)
      if (pixels >= 4) expect(pointWeight(pixels)).toBe(0)
    }
    const { params } = observe('mars', 200)
    expect(params.fallback.value.length()).toBeGreaterThan(0)
    expect(params.detailMix.value).toBe(0)
    await resolve('thumb/mars.jpg')
    for (let i = 0; i < 12; i++) observe('mars', 200)
    expect(params.previewMix.value).toBe(1)
    expect(params.detailMix.value).toBe(0)
    await resolve('planets/mars.jpg')
    observe('mars', 200)
    expect(params.detailMix.value).toBeGreaterThan(0)
    expect(params.detailMix.value).toBeLessThan(1)
    for (let i = 0; i < 16; i++) observe('mars', 200)
    expect(params.detailMix.value).toBe(1)
    observe('mars', 4)
    expect(params.detailMix.value).toBe(0)
  })

  it('limits concurrent full maps and gives the latest selection the next free slot', async () => {
    const { worlds, observe, resolve, load } = pending()
    const full = () => load.mock.calls.filter(([url]) => !url.includes('/thumb/'))
    for (const id of ['mars', 'venus', 'mercury', 'neptune'] as const) {
      const body = observe(id, 500)
      expect(body.frame.visible).toBe(true)
    }
    expect(full()).toHaveLength(2)
    await resolve('planets/mars.jpg')
    observe('neptune', 500)
    expect(full()[2][0]).toMatch(/planets\/neptune\.jpg$/)
    expect(worlds.bodies.get('mercury')!.loading).toBe(false)
    await resolve('planets/neptune.jpg')
    await resolve('planets/venus.jpg')
    observe('mercury', 500)
    await resolve('planets/mercury.jpg')
    observe('mercury', 500)
    expect([...worlds.bodies.values()].filter((b) => b.params.atlas.value)).toHaveLength(3)
  })

  it('keeps Saturn and the ring profile available after a failed full map', async () => {
    const { worlds, flight, observe, resolve, load } = pending()
    const saturn = observe('saturn', 240)
    await resolve('thumb/saturn.jpg')
    await resolve('rings.png')
    load.mock.calls.find(([url]) => url.endsWith('planets/saturn.jpg'))![3]!(new Error('unavailable'))
    await Promise.resolve()
    for (let i = 0; i < 20; i++) observe('saturn', 240)
    expect(saturn.failed).toBe(true)
    expect(saturn.frame.visible).toBe(true)
    expect(saturn.ring?.visible).toBe(true)
    expect(saturn.params.ringMix.value).toBe(1)
    expect(saturn.params.previewMix.value).toBe(1)
    expect(saturn.params.detailMix.value).toBe(0)
    worlds.render(date, flight, true, false, true, 1)
    expect(saturn.ring?.visible).toBe(false)
  })
})
