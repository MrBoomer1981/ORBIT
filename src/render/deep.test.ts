import { describe, expect, it, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Scene, TextureLoader, Texture, Vector3 } from 'three'
import { DeepSky, equatorial, fieldAxes, fieldCorners } from './deep'
import { archive, distanceLy, DeepCatalog } from '../engine/deep'
import { constellation, depthComparison, skyRegion } from '../engine/sky-context'
import { searchDeep } from '../astro/deep'
import { isSpatial, searchSky, skyTitle } from '../astro/sky-catalog'

function localData() {
  vi.stubGlobal(
    'fetch',
    async (path: string) =>
      new Response(readFileSync('public/' + path.slice(path.indexOf('deep/')), 'utf8')),
  )
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Deep-sky image registration', () => {
  it('preserves handedness, including a 90 degree clockwise north vector', () => {
    const normal = fieldAxes({ ra: 0, dec: 0 })
    expect(normal.radial.x).toBeCloseTo(1)
    expect(normal.right.y).toBeCloseTo(-1)
    expect(normal.up.z).toBeCloseTo(1)
    const rotated = fieldAxes({ ra: 0, dec: 0, northRight: 90 })
    expect(rotated.right.z).toBeCloseTo(1)
    expect(rotated.up.y).toBeCloseTo(1)
    expect(rotated.right.cross(rotated.up).dot(rotated.radial)).toBeCloseTo(-1)
  })
  it('places each target inside the corresponding signed TAN footprint and preserves archive bytes', async () => {
    localData()
    const cat = new DeepCatalog()
    await cat.ready
    expect(cat.fields.size).toBe(21)
    const manifest = JSON.parse(readFileSync('public/deep/fields/manifest.json', 'utf8'))
    for (const f of cat.fields.values()) {
      const o = cat.lookup.get(f.id)!
      const ray = equatorial(o.ra, o.dec)
      const { radial, right, up } = fieldAxes(f)
      const edge = (axis: Vector3, degrees: number) =>
        Math.abs(ray.dot(axis) / ray.dot(radial)) / Math.tan((degrees * Math.PI) / 360)
      expect(ray.dot(radial)).toBeGreaterThan(0)
      expect(edge(right, f.width), o.id).toBeLessThan(1)
      expect(edge(up, f.height ?? f.width), o.id).toBeLessThan(1)
      for (const corner of fieldCorners(f)) {
        expect(corner.length()).toBeCloseTo(1, 12)
        const edgeAngle = (axis: Vector3) =>
          (360 / Math.PI) * Math.atan(Math.abs(corner.dot(axis)) / corner.dot(radial))
        expect(edgeAngle(right)).toBeCloseTo(f.width, 8)
        expect(edgeAngle(up)).toBeCloseTo(f.height ?? f.width, 8)
      }
      const bytes = readFileSync('public/deep/fields/' + f.file)
      const digest = createHash('sha256').update(bytes).digest('hex')
      expect(digest).toBe(manifest.fields.find((r: { id: string }) => r.id === f.id).sha256)
      expect(f.credit.trim()).not.toBe('')
    }
  })
  it('separates angular context from depth and never fills missing distances', async () => {
    localData()
    const cat = new DeepCatalog()
    await cat.ready
    const orion = cat.lookup.get('dso-m42')!,
      m31 = cat.lookup.get('dso-m31')!
    expect(cat.objects.filter(isSpatial)).toHaveLength(15)
    expect(isSpatial(orion)).toBe(true)
    expect(isSpatial(m31)).toBe(false)
    expect(isSpatial(cat.lookup.get('dso-m87star')!)).toBe(false)
    expect(isSpatial(cat.lookup.get('dso-ngc7293')!)).toBe(false)
    expect(constellation(orion)).toBe('Орион')
    expect(skyRegion(orion)).toBe('Млечный Путь')
    expect(depthComparison(orion)).toMatchObject({ ly: 1500, ratio: 18, farther: false })
    expect(skyRegion(m31)).toBe('За пределами Млечного Пути')
    expect(depthComparison(m31)).toMatchObject({ ly: 2500000, farther: true })
    expect(depthComparison(cat.lookup.get('dso-ngc7293')!)).toBeUndefined()
    expect(cat.objects.filter((o) => constellation(o) === o.constellation)).toHaveLength(0)
  })
  it('keeps archive objects distinct from host galaxies, remnants and other catalog numbers', async () => {
    localData()
    const cat = new DeepCatalog()
    await cat.ready
    const first = (q: string) => searchDeep(cat.objects, q, 1)[0].id
    for (const o of cat.objects.filter((o) => archive[o.id] || cat.fields.has(o.id))) {
      for (const lang of ['ru', 'en'] as const) {
        expect(searchSky(cat.objects, skyTitle(o, lang), 1)[0]).toBe(o)
      }
    }
    expect(first('М87*')).toBe('dso-m87star')
    expect(first('M87')).toBe('dso-m87')
    expect(first('Андромеда')).toBe('dso-m31')
    expect(first('PSR J0534+2200')).toBe('dso-crab')
    expect(first('M1')).toBe('dso-m1')
    expect(distanceLy('dso-m33')).toBe(3000000)
    expect(distanceLy('dso-b33')).toBeUndefined()
    for (const a of Object.values(archive)) {
      expect(readFileSync('public/deep/compact/' + a!.file).readUInt16BE()).toBe(0xffd8)
    }
  })
  it('removes hidden deep-sky markers from hit testing when the context opens', async () => {
    localData()
    const chart = new DeepSky(new Scene())
    await chart.ready
    const faint = chart.objects.find(
      (o) =>
        o.mag && o.mag > 6 && o.mag < 8 && !o.designation.startsWith('M ') && !chart.fields.has(o.id),
    )!
    const ray = equatorial(faint.ra, faint.dec)
    const sky = {
      projectDirection: (p: Vector3) => (p.equals(ray) ? { x: 90, y: 120 } : undefined),
    } as import('./sky').Sky
    vi.stubGlobal('innerWidth', 1380)
    vi.stubGlobal('innerHeight', 850)
    chart.project(sky, 42, 'dso-m42', true)
    expect(chart.pick(90, 120)).toBe(faint.id)
    chart.context = true
    chart.project(sky, 42, 'dso-m42', true)
    expect(chart.pick(90, 120)).toBeUndefined()
    chart.project(sky, 42, faint.id, true)
    expect(chart.pick(90, 120)).toBe(faint.id)
  })
  it('invalidates in-flight photos, releases textures and waits for a new selection after an error', async () => {
    localData()
    const sky = new DeepSky(new Scene())
    await sky.ready
    const load = vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture())
    const texture = new Texture({ width: 512, height: 512 } as HTMLImageElement)
    const dispose = vi.spyOn(texture, 'dispose')
    sky.show('dso-m31')
    sky.show('dso-m51')
    load.mock.calls[0][1]!(texture)
    expect(dispose).toHaveBeenCalledOnce()
    expect(sky.state).toBe('loading')
    load.mock.calls[1][1]!(texture)
    expect(sky.state).toBe('ready')
    expect(sky.gpuBytes).toBeGreaterThan(0)
    sky.show('dso-m42')
    load.mock.calls[2][3]!(new Error('unavailable'))
    sky.show('dso-m42')
    expect(sky.state).toBe('error')
    expect(sky.gpuBytes).toBe(0)
    expect(load).toHaveBeenCalledTimes(3)
    expect(dispose).toHaveBeenCalledTimes(2)
  })
})
