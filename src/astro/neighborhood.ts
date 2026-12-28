import type { StarId } from '../engine/destinations'
import type { Vec3 } from './index'
import { russian } from './star-names'

export const neighborhoodRadiusPc = 100

export interface Neighbor {
  id: StarId
  /** Optional Russian map label. Always identify objects by catalog ID. */
  name: string
  /** Cartesian equatorial position in parsecs at J2016.0, relative to the Solar System. */
  position: Vec3
  /** Apparent magnitude at the catalog origin, Gaia G or HYG V for display only. */
  g: number
  bpRp: number | null
  bv?: number | null
  /** Omitted for the 20 pc core and bright or named outer landmarks. */
  tile?: number
}

type Row = [StarId, number, number, number, number, number | null]
interface Snapshot {
  epoch: string
  gaia: { sources: Row[] }
  hyg: { sources: Row[] }
}

/** See tools/prepare-neighborhood.mjs for the two source selections. */
export function decodeNeighborhood(snapshot: Snapshot): Neighbor[] {
  if (snapshot.epoch !== 'J2016.0') throw Error('Unexpected neighborhood epoch')
  const stars: Neighbor[] = []
  const ids = new Set<StarId>()
  for (const catalog of ['gaia', 'hyg'] as const) {
    for (const [id, x, y, z, g, color] of snapshot[catalog].sources) {
      const distance = Math.hypot(x, y, z)
      if (
        !id.startsWith(catalog + '-') ||
        !/^(?:gaia|hyg)-[0-9]+$/.test(id) ||
        ids.has(id) ||
        ![x, y, z, g].every(Number.isFinite) ||
        !(distance > 0 && distance <= 20.000001) ||
        (color !== null && !Number.isFinite(color))
      )
        throw Error('Invalid neighborhood record ' + id)
      ids.add(id)
      stars.push({
        id,
        name: russian[id] ?? '',
        position: [x, y, z],
        g,
        bpRp: catalog === 'gaia' ? color : null,
        bv: catalog === 'hyg' ? color : null,
      })
    }
  }
  return stars
}

async function read(file: string) {
  const response = await fetch(import.meta.env.BASE_URL + 'stars/neighborhood' + file)
  if (!response.ok) throw Error('Neighborhood HTTP ' + response.status)
  return response
}

// Each binary table contains two independent sections, Gaia followed by HYG.
// The header gives the first section's size and the combined record count.
function records(
  buffer: ArrayBuffer,
  width: number,
  visit: (id: StarId, data: DataView, offset: number, gaia: boolean) => void,
) {
  const data = new DataView(buffer)
  if (buffer.byteLength < 12 || data.getUint32(0) !== 0x4e313030) throw Error('Expected N100 table')
  const split = data.getUint32(4, true)
  const count = data.getUint32(8, true)
  if (split > count || !count || buffer.byteLength !== 12 + count * width)
    throw Error('Invalid N100 table length')
  for (let i = 0, offset = 12; i < count; i++, offset += width) {
    const raw = data.getBigUint64(offset, true)
    const gaia = i < split
    if (!raw || (!gaia && raw > Number.MAX_SAFE_INTEGER)) throw Error('Invalid N100 ID')
    visit(gaia ? `gaia-${raw}` : `hyg-${Number(raw)}`, data, offset + 8, gaia)
  }
}

type Detail = Pick<Neighbor, 'id' | 'bpRp' | 'bv'>

/** Point membership and measured color indices for one 50 pc cube, or resident landmarks (0). */
export async function loadTile(tile: number): Promise<Detail[]> {
  if (!Number.isInteger(tile) || tile < 0 || tile > 64) throw Error('Invalid N100 tile')
  const response = await read('/' + tile + '.bin')
  const rows: Detail[] = []
  records(await response.arrayBuffer(), 12, (id, data, offset, gaia) => {
    const raw = data.getFloat32(offset, true)
    const color = Number.isNaN(raw) ? null : raw
    if (color !== null && !Number.isFinite(color)) throw Error('Invalid N100 color')
    rows.push(gaia ? { id, bpRp: color } : { id, bpRp: null, bv: color })
  })
  return rows
}

export async function loadNeighborhood(): Promise<Neighbor[]> {
  const [core, index, landmarks] = await Promise.all([
    read('.json').then((r) => r.json()),
    read('/index.bin').then((r) => r.arrayBuffer()),
    loadTile(0),
  ])
  const stars = decodeNeighborhood(core)
  const ids = new Set(stars.map((s) => s.id))
  const resident = new Map(landmarks.map((s) => [s.id, s]))
  records(index, 40, (id, data, offset) => {
    const x = data.getFloat64(offset, true)
    const y = data.getFloat64(offset + 8, true)
    const z = data.getFloat64(offset + 16, true)
    const distance = Math.hypot(x, y, z)
    const g = data.getFloat32(offset + 24, true)
    const tile = data.getUint32(offset + 28, true)
    const detail = resident.get(id)
    if (
      ids.has(id) ||
      !(distance > 20 && distance <= neighborhoodRadiusPc + 0.000001) ||
      !Number.isFinite(g) ||
      tile > 64 ||
      (tile === 0) !== !!detail
    )
      throw Error('Invalid N100 record ' + id)
    ids.add(id)
    stars.push({
      id,
      name: russian[id] ?? '',
      position: [x, y, z],
      g,
      tile: tile || undefined,
      bpRp: detail?.bpRp ?? null,
      bv: detail?.bv,
    })
  })
  return stars
}
