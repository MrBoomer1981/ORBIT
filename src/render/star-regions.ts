import { Box3, MathUtils, Vector3 } from 'three'
import { loadTile, type Neighbor } from '../astro/neighborhood'
import type { StarId } from '../engine/destinations'
import type { Flight } from './camera'

type Source = { id: StarId; local: Vector3; world: Vector3 }
export const maxGroupSize = 420

export type Region = {
  id: StarId
  world: Vector3
  radiusPc: number
  count: number
}

// Bisect each volume along an approximate diameter. Following the source
// distribution avoids a visible grid of markers when viewed down a catalog
// axis. Each marker sits on the real source nearest its group's mean.
export function regions(sources: Source[], pc: number) {
  const result: Region[] = []
  function farthest(list: Source[], from: Vector3) {
    let extreme = list[0].local
    for (const { local } of list)
      if (local.distanceToSquared(from) > extreme.distanceToSquared(from)) extreme = local
    return extreme
  }
  function divide(list: Source[]) {
    const center = new Vector3()
    for (const { local } of list) center.add(local)
    center.divideScalar(list.length)
    if (list.length > maxGroupSize) {
      const tip = farthest(list, center)
      const axis = farthest(list, tip).clone().sub(tip)
      if (axis.lengthSq() > pc * pc) {
        const cut = center.dot(axis)
        const left: Source[] = [],
          right: Source[] = []
        for (const s of list) (s.local.dot(axis) < cut ? left : right).push(s)
        divide(left)
        divide(right)
        return
      }
    }
    let nearest = list[0]
    for (const s of list)
      if (s.local.distanceToSquared(center) < nearest.local.distanceToSquared(center)) nearest = s
    let radius = 0
    for (const s of list) radius = Math.max(radius, s.local.distanceToSquared(nearest.local))
    result.push({
      id: nearest.id,
      world: nearest.world,
      radiusPc: Math.sqrt(radius) / pc,
      count: list.length,
    })
  }
  if (sources.length) divide(sources)
  return result
}

type Tile = {
  id: number
  members: Map<StarId, number>
  bounds: Box3
  center: Vector3
  radius: number
  ready?: number
  loading: boolean
  weight: number
}

// Keep IDs and coordinates resident. Photometry arrives in small independent
// tables. Cache decoded colors directly in the point buffer for the return trip.
export class StarTiles {
  private tiles = new Map<number, Tile>()
  private pending = 0

  constructor(
    rows: Neighbor[],
    stars: Source[],
    private apply: (i: number, row: Pick<Neighbor, 'bpRp' | 'bv'>) => void,
  ) {
    rows.forEach((row, i) => {
      if (!row.tile) return
      let tile = this.tiles.get(row.tile)
      if (!tile) {
        tile = {
          id: row.tile,
          members: new Map(),
          bounds: new Box3(),
          center: new Vector3(),
          radius: 0,
          loading: false,
          weight: 0,
        }
        this.tiles.set(row.tile, tile)
      }
      tile.members.set(row.id, i)
      tile.bounds.expandByPoint(stars[i].local)
    })
    for (const tile of this.tiles.values()) {
      tile.bounds.getCenter(tile.center)
      tile.radius = tile.center.distanceTo(tile.bounds.max)
    }
  }

  get(id: number | undefined) {
    return id ? this.tiles.get(id) : undefined
  }

  private async request(tile: Tile) {
    tile.loading = true
    this.pending++
    try {
      const rows = await loadTile(tile.id)
      if (rows.length !== tile.members.size) throw Error('Incomplete tile')
      for (const row of rows) {
        const i = tile.members.get(row.id)
        if (i === undefined) throw Error('Unknown source ' + row.id)
        this.apply(i, row)
      }
    } catch (error) {
      // The positions are independent of this tile. Keep a neutral tint.
      console.warn('Using default stellar colors in tile ' + tile.id, error)
    } finally {
      tile.ready = performance.now()
      tile.members.clear()
      this.pending--
    }
  }

  update(f: Flight, sun: Vector3, focus?: StarId) {
    const now = performance.now()
    const inverse = f.inertial.clone().invert()
    const eye = f.eye.clone().sub(sun).applyQuaternion(inverse)
    const forward = f.camera.getWorldDirection(new Vector3()).applyQuaternion(inverse)
    const half = Math.atan(
      Math.tan(MathUtils.degToRad(f.camera.fov / 2)) * Math.hypot(f.camera.aspect, 1),
    )
    const cosine = Math.cos(half + 0.14)
    const delta = new Vector3()
    let next: Tile | undefined
    let nearest = Infinity
    for (const tile of this.tiles.values()) {
      if (tile.ready !== undefined) {
        tile.weight = MathUtils.smoothstep(now - tile.ready, 0, 250)
        continue
      }
      if (tile.loading || this.pending >= 3) continue
      delta.subVectors(tile.center, eye)
      const distance = delta.length()
      const target = focus && tile.members.has(focus)
      // Conservative cone around the viewport, with room for a drag.
      if (!target && delta.dot(forward) + tile.radius < cosine * distance) continue
      const priority = target ? -Infinity : distance - tile.radius
      if (priority < nearest) {
        next = tile
        nearest = priority
      }
    }
    // One new local request per frame bounds decoding and upload spikes.
    if (next) void this.request(next)
  }
}
