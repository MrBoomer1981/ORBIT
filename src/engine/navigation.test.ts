import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { ephemeris } from '../astro'
import { planetStates } from '../astro/planets'
import { vector } from '../render/coordinates'
import { AU, isPlanet, parentView, type Target } from './destinations'
import { lineage, nearest, overviewFor, scaleBar, screenDirection } from './navigation'

function positions(d: Date) {
  const eph = ephemeris(d),
    states = planetStates(d, eph.starAxes)
  return (key: Target) => {
    if (key === 'earth') return new Vector3()
    if (key === 'sun' || key === 'moon') return vector(eph[key])
    if (isPlanet(key)) return vector(states[key].position)
  }
}

describe('Observer and target geometry', () => {
  it('keeps the hierarchy independent from the current observer', () => {
    expect(lineage('europa').map((x) => x.body)).toEqual(['system', 'jupiter', 'europa'])
    expect(lineage(25544).map((x) => x.body)).toEqual(['system', 'earth', 25544])
    expect(parentView('moon')).toBe('lunar')
    expect(parentView('lunar')).toBe('inner')
    expect(parentView('inner')).toBe('system')
  })
  it.each(['2026-12-19T10:06:35Z', '2026-06-19T10:06:35Z'])('fits both neighborhoods at %s', (utc) => {
    const at = positions(new Date(utc))
    const earthEye = new Vector3(19651, 7682, 15186)
    const europaEye = at('europa')!.add(new Vector3(0, 7200, 0))
    const sun = at('sun')!
    expect(overviewFor(earthEye, 'europa', at, true).scope).toBe('lunar')
    expect(overviewFor(earthEye, 'moon', at).scope).toBe('lunar')
    expect(overviewFor(europaEye, 'io', at).scope).toBe('jovian')
    for (const [eye, target] of [
      [earthEye, 'europa'],
      [europaEye, 'earth'],
    ] as const) {
      const fit = overviewFor(eye, target, at)
      expect(fit.scope).toBe('system')
      expect(eye.distanceTo(sun)).toBeLessThan(fit.radius)
      expect(at(target)!.distanceTo(sun)).toBeLessThan(fit.radius)
      expect(fit.radius).toBeLessThan(8 * AU)
    }
    expect(nearest(europaEye, ['earth', 'moon', 'jupiter', 'europa', 25544], at)).toEqual({
      body: 'europa',
      distance: 7200,
    })
    expect(nearest(earthEye, ['earth', 'moon', 'jupiter', 'europa', 25544], at).body).toBe('earth')
    expect(overviewFor(earthEye, 'venus', at).scope).toBe('inner')
    expect(overviewFor(new Vector3(50 * AU, 0, 0), 'venus', at).scope).toBe('reach')
  })
  it('projects a bearing with the roll applied and reverses the y axis', () => {
    const c = new PerspectiveCamera()
    expect(screenDirection(c, new Vector3(0, 1, -1))).toBeCloseTo(-Math.PI / 2)
    expect(screenDirection(c, new Vector3(1, 0, 1))).toBeCloseTo(0)
    c.rotateZ(Math.PI / 2)
    expect(screenDirection(c, new Vector3(1, 0, -1))).toBeCloseTo(Math.PI / 2)
  })
  it.each([0.285, 4300, 440000, 2e6, 35 * AU, 160 * AU])(
    'keeps the scale bar true in the center plane at %d km',
    (distance) => {
      const bar = scaleBar(distance, 38, 850)
      expect(bar.pixels).toBeGreaterThan(40)
      expect(bar.pixels).toBeLessThanOrEqual(120)
      expect(
        (bar.pixels * 2 * distance * Math.tan((19 * Math.PI) / 180)) / 850 / (bar.size * bar.unit),
      ).toBeCloseTo(1, 12)
    },
  )
})
