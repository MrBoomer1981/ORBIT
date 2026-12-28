// Run from any directory with Node after refreshing either packaged catalog.
// Build a small J2016.0 snapshot without streaming every Gaia tile at startup.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../public/stars/', import.meta.url)
const read = (file) => readFileSync(new URL(file, root))
const json = (file) => JSON.parse(read(file))
const corePc = 20
const maxPc = 100

// Keep the two catalogs distinct, including their photometric systems and notices.
// Input Gaia tiles already exclude duplicate IDs and HYG positional matches within
// 3 arcsec at J2016.0 (tools/gaia.py). Do not merge nearby binary components here.
const gaia = []
const manifest = json('gaia/manifest.json')
const radians = Math.PI / 180
for (const { key, count } of manifest.tiles) {
  const tile = read('gaia/' + key + '.bin')
  if (tile.length !== count * 64) throw new Error('Invalid Gaia tile ' + key)
  for (let i = 0; i < tile.length; i += 64) {
    const parallax = tile.readFloatLE(i + 32)
    const error = tile.readFloatLE(i + 36)
    if (!(error > 0 && parallax >= 10 * error && parallax >= 1000 / maxPc)) continue
    const id = tile.readBigUInt64LE(i).toString()
    const ra = tile.readDoubleLE(i + 8) * radians
    const dec = tile.readDoubleLE(i + 16) * radians
    const distance = 1000 / parallax
    const xy = distance * Math.cos(dec)
    const colour = tile.readFloatLE(i + 28)
    gaia.push([
      'gaia-' + id,
      xy * Math.cos(ra),
      xy * Math.sin(ra),
      distance * Math.sin(dec),
      tile.readFloatLE(i + 24),
      Number.isNaN(colour) ? null : colour,
    ])
  }
}

const hyg = []
for (const [id, v, bv, x, y, z, vx, vy, vz] of json('hyg-v41.json')) {
  if (id === 0 || Math.hypot(x, y, z) >= 99999) continue
  const position = [x + 16 * vx, y + 16 * vy, z + 16 * vz]
  if (Math.hypot(...position) <= maxPc) hyg.push(['hyg-' + id, ...position, v, bv])
}

const ids = new Set([...gaia, ...hyg].map(([id]) => id))
if (ids.size !== gaia.length + hyg.length) throw Error('Repeated source ID')
// Preserve the original 20 pc sample and its ordering exactly.
const coreGaia = gaia.filter(([, x, y, z]) => Math.hypot(x, y, z) <= corePc)
const coreHyg = hyg.filter(([, x, y, z]) => Math.hypot(x, y, z) <= corePc)
const content = {
  epoch: 'J2016.0',
  gaia: {
    credit: 'ESA, Gaia DPAC. Gaia DR3, CC BY-NC 3.0 IGO. See gaia/NOTICE.txt.',
    fields: ['id', 'x_pc', 'y_pc', 'z_pc', 'G', 'BP-RP'],
    sources: coreGaia,
  },
  hyg: {
    credit: 'David Nash / Astronexus. HYG v4.1, CC BY-SA 4.0. See NOTICE.txt.',
    fields: ['id', 'x_pc', 'y_pc', 'z_pc', 'V', 'B-V'],
    sources: coreHyg,
  },
}
writeFileSync(new URL('neighborhood.json', root), JSON.stringify(content) + '\n')
console.log(`Within ${corePc} pc at J2016.0: ${coreGaia.length} Gaia, ${coreHyg.length} HYG`)

// Keep exact coordinates and IDs available for search and flight at every LOD.
// The heavy point layer is partitioned into 4 x 4 x 4 cubes in EQJ coordinates.
const output = new URL('neighborhood/', root)
mkdirSync(output, { recursive: true })
const names = json('hyg-names.json')
const proper = {}
for (const [id] of hyg) {
  const name = names[id.slice(4)]
  if (name) proper[id] = name
}
writeFileSync(
  new URL('../src/astro/hyg-spatial-names.json', import.meta.url),
  JSON.stringify(proper, null, 2) + '\n',
)

const shell = [...gaia, ...hyg].filter(([, x, y, z]) => Math.hypot(x, y, z) > corePc)
const tiles = Array.from({ length: 65 }, () => [])
const axis = (value) => Math.min(3, Math.floor((value + maxPc) / 50))

// Gaia first, HYG second, preserving the original catalog identifiers.
function writeRows(file, rows, width, encode) {
  const data = Buffer.alloc(12 + rows.length * width)
  data.write('N100')
  data.writeUInt32LE(rows.filter(([id]) => id.startsWith('gaia-')).length, 4)
  data.writeUInt32LE(rows.length, 8)
  rows.forEach((row, i) => {
    const offset = 12 + i * width
    const id = row[0]
    data.writeBigUInt64LE(BigInt(id.slice(id.indexOf('-') + 1)), offset)
    encode(data, offset + 8, row)
  })
  writeFileSync(new URL(file, output), data)
}
writeRows('index.bin', shell, 40, (data, offset, row) => {
  const [id, x, y, z, magnitude] = row
  const resident = proper[id] || magnitude <= 6.5
  const tile = resident ? 0 : 1 + axis(x) + 4 * axis(y) + 16 * axis(z)
  tiles[tile].push(row)
  data.writeDoubleLE(x, offset)
  data.writeDoubleLE(y, offset + 8)
  data.writeDoubleLE(z, offset + 16)
  data.writeFloatLE(magnitude, offset + 24)
  data.writeUInt32LE(tile, offset + 28)
})
tiles.forEach((rows, tile) => {
  if (!rows.length) return
  writeRows(tile + '.bin', rows, 12, (data, offset, row) => {
    data.writeFloatLE(row[5] ?? NaN, offset)
  })
})
console.log(
  `Within ${maxPc} pc at J2016.0: ${gaia.length} Gaia, ${hyg.length} HYG. ` +
    `${tiles[0].length} outer landmarks, ${tiles.slice(1).filter((t) => t.length).length} detail tiles.`,
)
