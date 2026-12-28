import { readFileSync } from 'node:fs'
import { Frustum, Matrix4, PerspectiveCamera } from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { decodeGaia } from '../astro/gaia'
import { GaiaStream, type GaiaManifest } from './gaia'

// Adjacent IDs above 2^53 would collide if converted to JS numbers.
const firstId = 4000000000000000001n
const id = (i: number) => String(firstId + BigInt(i))
const field = (left = -2, right = 2) =>
  new Frustum().setFromProjectionMatrix(new Matrix4().makeOrthographic(left, right, 2, -2, -2, 2))

function snapshot(keys: string[], rows = 1) {
  const manifest: GaiaManifest = {
    version: 1,
    updatedAt: '2026-12-19T00:00:00Z',
    count: rows * keys.length,
    tiles: keys.map((key, i) => ({
      key,
      count: rows,
      minG: 8 + i / 8,
      maxG: 8 + i / 8 + (rows - 1) / 10000,
    })),
  }
  const files = new Map<string, ArrayBuffer>()
  const index = new DataView(new ArrayBuffer(16 * manifest.count))
  files.set('lookup.bin', index.buffer)
  manifest.tiles.forEach(({ key, minG }, leaf) => {
    const data = new DataView(new ArrayBuffer(64 * rows))
    for (let row = 0; row < rows; row++) {
      // Reverse ID order inside each magnitude-sorted tile.
      const ordinal = leaf * rows + rows - 1 - row
      const source = firstId + BigInt(ordinal)
      index.setBigUint64(ordinal * 16, source, true)
      index.setUint32(ordinal * 16 + 8, leaf, true)
      index.setUint32(ordinal * 16 + 12, row, true)
      data.setBigUint64(row * 64, source, true)
      data.setFloat32(row * 64 + 24, minG + row / 10000, true)
      for (let i = 28; i < 64; i += 4) data.setFloat32(row * 64 + i, NaN, true)
    }
    files.set(key + '.bin', data.buffer)
  })
  const requests: string[] = []
  const fetch = vi.fn(async (url: string, _options: RequestInit) => {
    const name = url.split('/').at(-1)!
    requests.push(name)
    if (name === 'manifest.json') return Response.json(manifest)
    return new Response(files.get(name), { status: files.has(name) ? 200 : 404 })
  })
  vi.stubGlobal('fetch', fetch)
  const loaded = vi.fn()
  const evicted = vi.fn()
  const stream = new GaiaStream(loaded, evicted)
  const drained = () => vi.waitFor(() => expect(stream.loading).toBe(0), { interval: 2 })
  return { stream, loaded, evicted, drained, manifest, files, requests, fetch }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('matches every bundled index entry to a unique source in the correct magnitude-sorted tile', () => {
  const root = 'public/stars/gaia/'
  const manifest: GaiaManifest = JSON.parse(readFileSync(root + 'manifest.json', 'utf8'))
  const index = readFileSync(root + 'lookup.bin')
  expect(index.length).toBe(16 * manifest.count)
  const leaves = manifest.tiles.map(({ key, count, minG, maxG }) => {
    const data = readFileSync(root + key + '.bin')
    const stars = decodeGaia(Uint8Array.from(data).buffer)
    expect(stars).toHaveLength(count)
    expect(stars[0].g).toBe(minG)
    expect(stars[count - 1].g).toBe(maxG)
    return data
  })
  expect(manifest.tiles.reduce((sum, tile) => sum + tile.count, 0)).toBe(manifest.count)
  let previous = 0n
  for (let offset = 0; offset < index.length; offset += 16) {
    const source = index.readBigUInt64LE(offset)
    const tile = leaves[index.readUInt32LE(offset + 8)]
    const row = index.readUInt32LE(offset + 12)
    if (source <= previous || tile.readBigUInt64LE(64 * row) !== source)
      throw Error('Invalid Gaia index entry for ' + source)
    previous = source
  }
})

it('traverses the ICRS octree by field and magnitude, padding leaf edges for proper motion', async () => {
  const { stream, requests, drained } = snapshot(['03', '30', '31', '47'])
  const camera = new PerspectiveCamera(38, 1, 0.01, 2)
  const sky = new Frustum().setFromProjectionMatrix(camera.projectionMatrix)
  stream.update(null, 15)
  expect(requests).toEqual([])
  stream.update(sky, 8)
  await drained()
  expect(requests).toEqual(['manifest.json', '03.bin'])
  stream.update(sky, 15)
  await drained()
  expect([...stream.visible]).toEqual(['03', '30'])
  stream.update(field(0.01), 8)
  expect(stream.visible.has('03')).toBe(true)
  stream.update(field(0.02), 8)
  expect(stream.visible.size).toBe(0)
  stream.update(sky, 15)
  expect(requests).toEqual(['manifest.json', '03.bin', '30.bin'])
})

it('uses a lazy index and coalesces concurrent exact lookups outside the view', async () => {
  const { stream, loaded, requests } = snapshot(['00', '11'], 3)
  expect(await stream.lookup('invalid')).toBeUndefined()
  expect(requests).toEqual([])
  const result = await Promise.all([0, 1, 0, 5, 6].map((i) => stream.lookup(id(i))))
  expect(result.map((star) => star?.id)).toEqual([id(0), id(1), id(0), id(5), undefined])
  expect(requests).toEqual(['manifest.json', 'lookup.bin', '00.bin', '11.bin'])
  expect(loaded).toHaveBeenCalledTimes(2)
  expect(stream.visible.size).toBe(0)
  expect(stream.resident).toBe(6)
})

it('limits transfers to four, discards late results after a pan and services a pending lookup', async () => {
  const { stream, requests, loaded, drained, fetch } = snapshot([
    '00',
    '01',
    '02',
    '03',
    '04',
    '05',
    '10',
    '11',
  ])
  let release!: () => void
  const gate = new Promise<void>((resume) => (release = resume))
  const signals: AbortSignal[] = []
  let active = 0
  let peak = 0
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    peak = Math.max(peak, ++active)
    const response = await fetch(url, options)
    if (url.endsWith('.bin')) {
      signals.push(options.signal!)
      await gate
    }
    active--
    return response
  })
  stream.update(field(-2, -0.02), 20)
  await vi.waitFor(() => expect(signals).toHaveLength(4), { interval: 2 })
  const selected = stream.lookup(id(7))
  stream.update(field(0.02), 20)
  expect(signals.every((signal) => signal.aborted)).toBe(true)
  release()
  expect((await selected)?.id).toBe(id(7))
  await drained()
  expect(peak).toBe(4)
  expect(requests).not.toContain('04.bin')
  expect(requests).not.toContain('05.bin')
  expect(loaded.mock.calls.map(([key]) => key).sort()).toEqual(['10', '11'])
  expect(stream.failed).toBe(0)
})

it('keeps visible leaves pinned and evicts the least recently seen off-screen leaves first', async () => {
  const keys = Array.from({ length: 40 }, (_, i) => i.toString(8).padStart(2, '0'))
  const { stream, evicted, drained } = snapshot(keys, 1600)
  stream.update(field(), 20)
  await drained()
  expect(stream.resident).toBe(64_000)
  stream.update(field(-2, -0.02), 20)
  expect(evicted).not.toHaveBeenCalled()
  stream.update(null, 20)
  expect(stream.visible.size).toBe(0)
  expect(stream.resident).toBe(59_200)
  expect(stream.cached).toBe(37)
  expect(evicted.mock.calls.map(([key]) => key)).toEqual(['10', '11', '12'])
})

it('backs off after invalid metadata or truncated data, then recovers without stale callbacks', async () => {
  const { stream, fetch, manifest, files, loaded, drained } = snapshot(['10', '11'])
  let now = Date.now()
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  fetch.mockResolvedValueOnce(
    Response.json({ ...manifest, tiles: [manifest.tiles[0], manifest.tiles[0]] }),
  )
  stream.update(field(), 20)
  await drained()
  expect(stream.failed).toBe(1)
  expect(stream.manifest).toBeUndefined()
  stream.update(field(), 20)
  expect(fetch).toHaveBeenCalledTimes(1)
  const full = files.get('10.bin')!
  files.set('10.bin', full.slice(0, 30))
  now += 5000
  stream.update(field(), 20)
  await drained()
  expect(stream.failed).toBe(1)
  expect(stream.cached).toBe(1)
  expect(await stream.lookup(id(0))).toBeUndefined()
  files.set('10.bin', full)
  now += 5000
  stream.update(field(), 20)
  await drained()
  expect(stream.failed).toBe(0)
  expect(loaded).toHaveBeenCalledTimes(2)
  expect((await stream.lookup(id(0)))?.id).toBe(id(0))
})
