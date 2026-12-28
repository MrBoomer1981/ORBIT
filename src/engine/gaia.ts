import { Box3, Vector3, type Frustum } from 'three'
import { decodeGaia, type GaiaStar } from '../astro/gaia'

const root = import.meta.env.BASE_URL + 'stars/gaia/'
const concurrency = 4
const idleBudget = 60_000
const retryMs = 5_000
const indexStride = 16

interface Tile {
  key: string
  count: number
  minG: number
  maxG: number
}

export interface GaiaManifest {
  version: 1
  updatedAt: string
  count: number
  tiles: Tile[]
}

class Cell {
  private bounds: Box3
  private children = new Map<string, Cell>()
  private tile?: Tile
  private minG = Infinity

  constructor(key: string) {
    const min = new Vector3(-1, -1, -1)
    let size = 2
    for (const digit of key) {
      size /= 2
      if (Number(digit) & 1) min.x += size
      if (Number(digit) & 2) min.y += size
      if (Number(digit) & 4) min.z += size
    }
    // Include proper motion across the 1800–2200 timeline at the edge of the field.
    this.bounds = new Box3(min, min.clone().addScalar(size)).expandByScalar(0.014)
  }

  insert(tile: Tile) {
    let node: Cell = this
    for (let i = 0; i < tile.key.length; i++) {
      if (node.tile) throw Error('Overlapping Gaia leaves')
      node.minG = Math.min(node.minG, tile.minG)
      const digit = tile.key[i]
      if (!node.children.has(digit)) node.children.set(digit, new Cell(tile.key.slice(0, i + 1)))
      node = node.children.get(digit)!
    }
    if (node.tile || node.children.size) throw Error('Overlapping Gaia leaves')
    node.tile = tile
    node.minG = tile.minG
  }

  collect(frustum: Frustum, limitG: number, visible: Set<string>) {
    if (this.minG > limitG || !frustum.intersectsBox(this.bounds)) return
    if (this.tile) visible.add(this.tile.key)
    else for (const child of this.children.values()) child.collect(frustum, limitG, visible)
  }
}

function buildTree(manifest: GaiaManifest) {
  if (
    manifest.version !== 1 ||
    !Number.isFinite(Date.parse(manifest.updatedAt)) ||
    !Array.isArray(manifest.tiles) ||
    !manifest.tiles.length
  )
    throw Error('Invalid Gaia manifest')
  const tree = new Cell('')
  let count = 0
  for (const tile of manifest.tiles) {
    if (
      typeof tile.key !== 'string' ||
      !/^[0-7]{1,9}$/.test(tile.key) ||
      !Number.isSafeInteger(tile.count) ||
      tile.count < 1 ||
      !Number.isFinite(tile.minG) ||
      !Number.isFinite(tile.maxG) ||
      tile.minG > tile.maxG
    )
      throw Error('Invalid Gaia leaf')
    count += tile.count
    tree.insert(tile)
  }
  if (count !== manifest.count) throw Error('Incomplete Gaia manifest')
  return tree
}

export class GaiaStream {
  manifest?: GaiaManifest
  readonly visible = new Set<string>()
  private tree?: Cell
  private tiles = new Map<string, Tile>()
  private index?: DataView
  private frustum: Frustum | null = null
  private limitG = 0
  private cache = new Map<string, GaiaStar[]>()
  private idle = new Set<string>()
  private pending = new Map<string, Promise<void>>()
  private cancellable = new Map<string, AbortController>()
  private retryAfter = new Map<string, number>()
  private active = 0
  private waiting: (() => void)[] = []

  constructor(
    private onLoad: (key: string, stars: GaiaStar[]) => void,
    private onEvict: (key: string) => void,
  ) {}

  get loading() {
    return this.pending.size
  }
  get failed() {
    return this.retryAfter.size
  }
  get incomplete() {
    if (this.retryAfter.has('manifest')) return true
    for (const key of this.retryAfter.keys()) if (this.visible.has(key)) return true
    return false
  }
  get cached() {
    return this.cache.size
  }
  get resident() {
    let count = 0
    for (const stars of this.cache.values()) count += stars.length
    return count
  }

  update(frustum: Frustum | null, limitG: number) {
    this.frustum = frustum
    this.limitG = limitG
    this.visible.clear()
    if (frustum) {
      if (!this.tree) {
        void this.request('manifest', true)
        return
      }
      this.tree.collect(frustum, limitG, this.visible)
    }
    for (const [key, controller] of this.cancellable) {
      if (!this.visible.has(key)) controller.abort()
    }
    this.trim()
    this.pump()
  }

  private trim() {
    // A tile enters the LRU only when it leaves the field, so visible tiles stay pinned.
    let extra = 0
    for (const [key, stars] of this.cache) {
      if (this.visible.has(key)) this.idle.delete(key)
      else {
        this.idle.add(key)
        extra += stars.length
      }
    }
    for (const key of this.idle) {
      if (extra <= idleBudget) break
      extra -= this.cache.get(key)!.length
      this.cache.delete(key)
      this.idle.delete(key)
      this.onEvict(key)
    }
  }

  private pump() {
    // Derive the remaining work from the latest view instead of queuing an entire pan.
    for (const key of this.visible) {
      if (this.active >= concurrency) break
      if (!this.cache.has(key) && !this.pending.has(key)) void this.request(key)
    }
  }

  private request(key: string, keep = false): Promise<void> | undefined {
    const current = this.pending.get(key)
    if (current) {
      if (keep && this.cancellable.get(key)?.signal.aborted)
        return current.then(() => this.request(key, true))
      if (keep) this.cancellable.delete(key)
      return current
    }
    if (Date.now() < (this.retryAfter.get(key) ?? 0)) return
    const controller = new AbortController()
    if (!keep) this.cancellable.set(key, controller)
    const task = this.load(key, controller.signal)
      .then(() => {
        this.retryAfter.delete(key)
      })
      .catch(() => {
        if (!controller.signal.aborted) this.retryAfter.set(key, Date.now() + retryMs)
      })
      .finally(() => {
        this.pending.delete(key)
        this.cancellable.delete(key)
        const resume = this.waiting.shift()
        if (resume) resume()
        else this.active--
        this.pump()
      })
    this.pending.set(key, task)
    return task
  }

  private async load(key: string, signal: AbortSignal) {
    // Explicit ID lookups share the four transfer slots with the camera.
    if (this.active < concurrency) this.active++
    else await new Promise<void>((resume) => this.waiting.push(resume))
    const file = key === 'manifest' ? 'manifest.json' : key + '.bin'
    const response = await fetch(root + file, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    })
    if (!response.ok) throw Error('Gaia HTTP ' + response.status)
    if (key === 'manifest') {
      const manifest: GaiaManifest = await response.json()
      this.tree = buildTree(manifest)
      this.tiles = new Map(manifest.tiles.map((tile) => [tile.key, tile]))
      this.manifest = manifest
      this.update(this.frustum, this.limitG)
      return
    }
    const bytes = await response.arrayBuffer()
    if (signal.aborted) return
    if (key === 'lookup') {
      if (bytes.byteLength !== this.manifest!.count * indexStride) throw Error('Invalid Gaia index')
      this.index = new DataView(bytes)
      return
    }
    const stars = decodeGaia(bytes)
    const tile = this.tiles.get(key)!
    if (
      stars.length !== tile.count ||
      stars[0].g !== Math.fround(tile.minG) ||
      stars[stars.length - 1].g !== Math.fround(tile.maxG)
    )
      throw Error('Gaia tile differs from manifest')
    this.onLoad(key, stars)
    this.cache.set(key, stars)
    this.trim()
  }

  async lookup(id: string): Promise<GaiaStar | undefined> {
    if (!/^[1-9]\d{0,19}$/.test(id)) return
    if (!this.manifest) await this.request('manifest', true)
    if (!this.manifest) return
    if (!this.index) await this.request('lookup', true)
    if (!this.index) return
    const target = BigInt(id)
    let lo = 0
    let hi = this.manifest.count
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      const offset = mid * indexStride
      const candidate = this.index.getBigUint64(offset, true)
      if (candidate < target) lo = mid + 1
      else if (candidate > target) hi = mid
      else {
        const tile = this.manifest.tiles[this.index.getUint32(offset + 8, true)]
        const row = this.index.getUint32(offset + 12, true)
        if (!tile || row >= tile.count) return
        if (!this.cache.has(tile.key)) await this.request(tile.key, true)
        if (this.idle.delete(tile.key)) this.idle.add(tile.key)
        const star = this.cache.get(tile.key)?.[row]
        if (star?.id === id) return star
        return
      }
    }
  }
}
