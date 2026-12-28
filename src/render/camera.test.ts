import { Quaternion, Vector3 } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Flight, flightSample } from './camera'
import { AU } from '../engine/destinations'

describe('Solar system camera', () => {
  beforeEach(() => {
    vi.stubGlobal('innerWidth', 1380)
    vi.stubGlobal('innerHeight', 850)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    [22000, 4300, 6700],
    [400000, 8000, 10 * AU],
    [7e6, 100 * AU, 170 * AU],
  ])('keeps a smooth path from %d km to %d km over %d km', (a, b, d) => {
    expect(flightSample(a, b, d, 0).distance / a).toBeCloseTo(1, 10)
    expect(flightSample(a, b, d, 1).distance / b).toBeCloseTo(1, 10)
    expect(flightSample(a, b, d, 0).travel).toBe(0)
    let last = 0
    for (let i = 0; i <= 200; i++) {
      const { travel, distance } = flightSample(a, b, d, i / 200)
      expect(travel).toBeGreaterThanOrEqual(last)
      expect(distance).toBeGreaterThanOrEqual(0.999 * Math.min(a, b))
      last = travel
    }
    expect(last).toBe(1)
  })

  it('opens an unregistered archive at the source direction without an implied photo scale', () => {
    const f = new Flight(new Vector3(AU, 0, 0))
    const frame = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.53)
    const source = new Vector3(-0.963, -0.13, 0.21).normalize()
    f.aim('dso-m42', new Vector3(0, 1, 0), frame, 0.46)
    f.update(0.1, new Vector3(), false, frame)
    f.aim('dso-m87star', source, frame, 42, true)
    f.update(1 / 60, new Vector3(), false, frame)
    expect(f.camera.fov).toBeCloseTo(42, 10)
    const actual = f.camera.getWorldDirection(new Vector3())
    expect(actual.distanceTo(source.clone().applyQuaternion(frame))).toBeLessThan(1e-10)
  })

  it('cancels the changing Earth frame during a flight at seven days per second', () => {
    const sun = new Vector3(AU, 0, 0)
    const from = new Vector3(9 * AU, 0, 0)
    const to = new Vector3(0, 0, 1.3 * AU)
    const stationary = new Flight(sun),
      accelerated = new Flight(sun)
    for (const f of [stationary, accelerated]) {
      f.move('saturn', from, 60268, sun, new Quaternion(), true)
      f.move('mars', to, 3396, sun)
      expect(f.departing).toBe('saturn')
    }
    for (let i = 1; i <= 160; i++) {
      const frame = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (-i / 60) * 7 * Math.PI * 2)
      stationary.update(1 / 60, to, false, new Quaternion(), from)
      accelerated.update(
        1 / 60,
        to.clone().applyQuaternion(frame),
        false,
        frame,
        from.clone().applyQuaternion(frame),
      )
      const inv = frame.invert()
      expect(accelerated.eye.clone().applyQuaternion(inv).distanceTo(stationary.eye)).toBeLessThan(1e-4)
      expect(
        accelerated.camera.up.clone().applyQuaternion(inv).distanceTo(stationary.camera.up),
      ).toBeLessThan(1e-10)
    }
    expect(accelerated.rolling).toBe(false)
    expect(stationary.center.distanceTo(to)).toBe(0)
  })
})

describe('Continuous navigation', () => {
  const sun = new Vector3(AU, 0, 0)
  const earth = new Vector3()
  const iss = new Vector3(6800, 0, 0)
  const moon = new Vector3(384400, 0, 0)
  const europa = new Vector3(4.6 * AU, 0.3 * AU, -AU)
  const jovian = europa.clone().add(new Vector3(671000, 0, 0))
  const frame = new Quaternion()
  function start() {
    const f = new Flight(sun)
    f.obstacles = [
      { center: sun, radius: 695700 },
      { center: moon, radius: 1737.4 },
      { center: jovian, radius: 71492 },
      { center: europa, radius: 1562.6 },
    ]
    f.move('earth', earth, 6378.137, sun, frame, true)
    f.update(0, earth, false)
    return f
  }
  function advance(f: Flight, seconds: number, target: Vector3, origin?: Vector3) {
    for (let i = 0; i < Math.round(60 * seconds); i++) f.update(1 / 60, target, false, frame, origin)
  }
  beforeEach(() => {
    vi.stubGlobal('innerWidth', 1380)
    vi.stubGlobal('innerHeight', 850)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('pauses translation, allows looking around and resumes at a new tempo through Jupiter', () => {
    const f = start()
    f.move('europa', europa, 1562.6, sun)
    advance(f, 0.9, europa, earth)
    f.paused = true
    const here = f.eye.clone()
    const heading = f.camera.quaternion.clone()
    const progress = f.progress
    f.spin(300, -60)
    advance(f, 2, europa, earth)
    expect(f.progress).toBe(progress)
    expect(f.eye.distanceTo(here)).toBe(0)
    expect(f.camera.quaternion.angleTo(heading)).toBeGreaterThan(0.1)
    f.paused = false
    f.tempo = 2
    advance(f, 0.25, europa, earth)
    expect(f.progress).toBeCloseTo((progress * 1.4) / 0.9, 7)
    let sawParent = false
    for (let i = 0; i < 120; i++) {
      f.update(1 / 60, europa, false, frame, earth)
      if (f.progress > 0.63 && f.progress < 0.68) {
        const p = jovian.clone().sub(f.eye).project(f.camera)
        sawParent ||= Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1
      }
    }
    expect(sawParent).toBe(true)
    expect(f.rolling).toBe(false)
    expect(f.center.equals(europa)).toBe(true)
    expect(f.camera.quaternion.angleTo(heading)).toBeLessThan(1e-6)
  })

  it('turns in place and preserves a relative pose during a temporary system view', () => {
    const f = start()
    const here = f.eye.clone()
    f.lookAt(europa)
    advance(f, 2.5, earth)
    expect(f.eye.distanceTo(here)).toBeLessThan(1e-9)
    const ray = europa.clone().sub(here).normalize()
    expect(f.camera.getWorldDirection(new Vector3()).distanceTo(ray)).toBeLessThan(1e-8)
    const pose = f.pose()
    const map = f.fork()
    map.move('system', sun, 695700, sun)
    map.fit(sun.distanceTo(europa) * 1.1)
    map.orient('top')
    advance(map, 3, sun)
    expect(map.eye.y).toBeGreaterThan(6 * AU)
    expect(f.pose()).toEqual(pose)
    expect(f.eye.equals(here)).toBe(true)
    map.move('earth', earth, 6378.137, sun, frame, true)
    map.restore(JSON.parse(JSON.stringify(pose)))
    map.update(0, earth, false)
    expect(map.eye.equals(here)).toBe(true)
    expect(map.camera.quaternion.equals(f.camera.quaternion)).toBe(true)
    expect(map.camera.projectionMatrix.equals(f.camera.projectionMatrix)).toBe(true)
  })

  it('restores a legacy body-relative view in the body frame at its new position', () => {
    const f = start()
    f.move('moon', moon, 1737.4, sun, frame, true)
    f.restore({ id: 'moon', lon: 0, lat: 0, tilt: 0.2, distance: 4000, fov: 22 })
    const later = new Vector3(0, 0, 370000)
    const turned = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2)
    f.update(0, later, false, turned)
    expect(f.eye.distanceTo(new Vector3(0, 0, 366000))).toBeLessThan(1e-8)
    expect(f.camera.fov).toBe(22)
    expect(f.pose().tilt).toBe(0.2)
  })

  it('reverses wheel zoom across the ISS, lunar and planetary scales without rotating the camera', () => {
    const f = start()
    f.move(25544, iss, 0, sun, frame, true)
    f.approach(true)
    advance(f, 4, iss)
    const initial = f.eye.clone()
    const direction = f.camera.getWorldDirection(new Vector3())
    for (const sign of [1, -1]) {
      for (let i = 0; i < 46; i++) f.zoom(sign * 0.55)
      for (let i = 0; i < 340; i++) {
        const previous = f.distance
        f.update(1 / 60, iss, false)
        expect(Math.abs(Math.log(f.distance / previous))).toBeLessThanOrEqual(7.001 / 60)
        expect(f.camera.getWorldDirection(new Vector3()).distanceTo(direction)).toBeLessThan(1e-8)
        expect(f.eye.length()).toBeGreaterThan(6378)
      }
      if (sign > 0) expect(f.distance).toBeGreaterThan(120 * AU)
    }
    expect(f.eye.distanceTo(initial)).toBeLessThan(1e-6)
    expect(f.focus).toBe(25544)
    f.zoom(10)
    advance(f, 0.5, iss)
    const previous = f.distance
    f.zoom(-0.2)
    f.update(1 / 60, iss, false)
    expect(f.distance).toBeLessThan(previous)
  })

  it('preserves pose on redirection during transit and from a translated free camera', () => {
    const f = start()
    f.move('moon', moon, 1737.4, sun)
    advance(f, 0.65, moon, earth)
    function redirect() {
      const here = f.eye.clone()
      const heading = f.camera.getWorldDirection(new Vector3())
      f.move('europa', europa, 1562.6, sun, new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.7))
      f.update(0, europa, false, new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.7))
      expect(f.eye.distanceTo(here)).toBeLessThan(1e-5)
      expect(f.camera.getWorldDirection(new Vector3()).distanceTo(heading)).toBeLessThan(1e-8)
    }
    redirect()
    f.setMode('free')
    const before = f.eye.clone()
    for (let i = 0; i < 30; i++) {
      f.translate(1, 0, 1, 1 / 60)
      f.update(1 / 60, europa, false)
    }
    expect(f.eye.distanceTo(before)).toBeGreaterThan(1)
    redirect()
  })

  it.each(['flight', 'free', 'zoom'])(
    'carries the incoming %s velocity into a redirected flight',
    (kind) => {
      const f = start()
      const step = 1 / 240
      const goal = kind === 'flight' ? moon : earth
      if (kind === 'flight') f.move('moon', moon, 1737.4, sun)
      if (kind === 'free') f.setMode('free')
      if (kind === 'zoom') f.zoom(2)
      for (let i = 0; i < (kind === 'flight' ? 163 : 80); i++) {
        if (kind === 'free') f.translate(1, 0, 0, step)
        f.update(step, goal, false, frame, earth)
      }
      const before = f.eye.clone()
      f.update(step, goal, false, frame, earth)
      const velocity = f.eye.clone().sub(before).divideScalar(step)
      expect(velocity.length()).toBeGreaterThan(1)
      const here = f.eye.clone()
      f.tempo = 2
      f.move('europa', europa, 1562.6, sun)
      const dt = 1e-5
      const origin = f.departing === 'earth' ? earth : undefined
      f.update(dt, europa, false, frame, origin)
      const after = f.eye.clone().sub(here).divideScalar(dt)
      expect(after.distanceTo(velocity) / velocity.length()).toBeLessThan(0.005)
      f.paused = true
      const paused = f.eye.clone()
      advance(f, 0.5, europa, origin)
      expect(f.eye.distanceTo(paused)).toBeLessThan(1e-6)
      f.paused = false
      advance(f, 3, europa, origin)
      expect(f.center.distanceTo(europa)).toBeLessThan(1e-6)
    },
  )

  it('brakes before traversing an unselected surface even at high free-flight speed', () => {
    const f = start()
    f.setMode('free')
    f.lookAt(moon)
    advance(f, 3, earth)
    f.tempo = 10
    for (let i = 0; i < 80; i++) {
      f.translate(0, 0, 1, 0.1)
      f.update(0.1, earth, false)
      expect(f.eye.distanceTo(moon)).toBeGreaterThan(1747.39)
    }
    expect(f.eye.x).toBeLessThan(moon.x)
    expect(f.eye.distanceTo(moon)).toBeCloseTo(1747.4, 4)
  })

  it('keeps gaze stable during a radial detour around an aligned third body', () => {
    const f = start()
    f.restore({ id: 'earth', lon: 0, lat: 0, tilt: 0, distance: 20000, fov: 38 })
    f.update(0, earth, false)
    const gaze = f.camera.getWorldDirection(new Vector3())
    f.zoom(4)
    for (let i = 0; i < 200; i++) {
      const prev = f.eye.clone()
      f.update(1 / 60, earth, false)
      const delta = f.eye.clone().sub(prev)
      if (!delta.lengthSq()) continue
      const t = moon.clone().sub(prev).dot(delta) / delta.lengthSq()
      prev.addScaledVector(delta, Math.min(1, Math.max(0, t)))
      expect(prev.distanceTo(moon)).toBeGreaterThan(1737.4)
      expect(f.camera.getWorldDirection(new Vector3()).distanceTo(gaze)).toBeLessThan(1e-10)
    }
    expect(f.eye.x).toBeGreaterThan(moon.x)
  })

  it('aligns the view with an inclined system plane without changing the range', () => {
    const f = start()
    const distance = f.distance
    const reference = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.4)
    const normal = new Vector3(0, 1, 0).applyQuaternion(reference)
    f.align(reference)
    advance(f, 4, earth)
    expect(f.eye.length()).toBeCloseTo(distance, 6)
    expect(f.eye.clone().normalize().dot(normal)).toBeCloseTo(0, 8)
    expect(new Vector3(0, 1, 0).applyQuaternion(f.camera.quaternion).angleTo(normal)).toBeLessThan(1e-6)
  })

  it('supports low motion, explicit lighting and independent field-of-view changes', () => {
    const f = start()
    f.reducedMotion = true
    f.move('moon', moon, 1737.4, sun)
    f.update(1 / 60, moon, false)
    expect(f.rolling).toBe(false)
    f.orient('light', sun)
    f.update(1 / 60, moon, false)
    const here = f.eye.clone()
    expect(here.clone().sub(moon).normalize().x).toBeCloseTo(1, 10)
    f.setFov(65)
    f.update(1 / 60, moon, false)
    expect(f.camera.fov).toBe(65)
    expect(f.eye.equals(here)).toBe(true)
  })
})
