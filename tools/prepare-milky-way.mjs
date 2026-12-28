// Rebuild the offline illustration with node tools/prepare-milky-way.mjs.
// All coordinates below are galactocentric kpc. See docs/milky-way.md.
// No measured stellar catalog enters this model.
import { gzipSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const directory = new URL('../public/galaxy/', import.meta.url)
mkdirSync(directory, { recursive: true })
const side = 2048
const span = 36
const field = Buffer.alloc(side * side * 4)
const { exp, log, cos, sin, sqrt, PI, atan2, floor } = Math
const rad = PI / 180
const clamp = (x) => Math.min(1, Math.max(0, x))
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
let state = 0x8ac77e18
const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
const lattice = Float32Array.from({ length: 256 ** 2 }, () => 2 * random() - 1)
const cell = (x, y) => lattice[(x & 255) + ((y & 255) << 8)]
function noise(x, y) {
  const i = floor(x),
    j = floor(y)
  const u = smooth(x - i),
    v = smooth(y - j)
  return (
    (cell(i, j) * (1 - u) + cell(i + 1, j) * u) * (1 - v) +
    (cell(i, j + 1) * (1 - u) + cell(i + 1, j + 1) * u) * v
  )
}
function clouds(x, y) {
  let total = 0,
    amp = 0.64
  for (let k = 0; k < 7; k++) {
    total += amp * noise(x, y)
    const tmp = 1.57 * x - 1.31 * y
    y = 1.31 * x + 1.57 * y
    x = tmp
    amp *= 0.71
  }
  return total
}

// Extend four approximate crossings of the Sun–center line as independent
// logarithmic spirals. The Local Arm has its own pitch and a finite extent.
const tracks = [4.45, 5.42, 6.87, 10.07].map((r, i) => [log(r), Math.tan([12, 12, 12, 11][i] * rad)])
const tau = PI * 2
function density(x, y, i) {
  const r = Math.hypot(x, y)
  if (r >= 17.8) return
  const beta = atan2(y, -x)
  const theta = beta + 3.45 * log(1 + r)
  const u = r * cos(theta),
    v = r * sin(theta)
  const warp = clouds(u * 0.61 + 3, v * 0.61 + 1)
  const grains = clouds(u * 1.6, v * 1.6)
  const lanes = clouds(u * 1.8 - 16, v * 1.8 + 30)
  const radius = r + 0.36 * warp + 0.13 * grains + 0.24 * clouds(x * 0.42, y * 0.42)
  const width = 0.15 + 0.034 * r
  let arms = 0,
    dust = 0,
    halo = 0
  for (const [origin, slope] of tracks) {
    const turn = Math.round(((origin - log(r)) / slope - beta) / tau)
    const ridge = exp(origin - (beta + turn * tau) * slope)
    const offset = (radius - ridge) / width
    arms += exp(-0.72 * offset * offset)
    halo += exp(-0.115 * offset * offset)
    dust += exp(-1.6 * (offset + 0.89 + 0.29 * lanes) ** 2)
  }
  const short = smooth((beta / rad + 8) / 8) * smooth((34 - beta / rad) / 8)
  const local = (radius - 8.26 * exp(-(beta - 9 * rad) * Math.tan(11.4 * rad))) / 0.31
  arms += short * exp(-0.51 * local * local)
  dust += short * exp(-0.85 * (local + 0.7) ** 2)
  halo += short * exp(-0.19 * local * local)
  const fade = smooth((17.8 - r) / 5)
  const envelope = fade * smooth((r - 2.6) / 2.4) * exp(-Math.max(0, r - 7) / 7)
  const patches = clamp(0.39 + 0.62 * warp + 0.62 * grains + 0.26 * noise(4 * x, 4 * y))
  const old = fade * exp(-r / 6.55) * (0.52 + 0.2 * warp + 0.12 * grains + 0.21 * halo)
  const young = envelope * (0.62 * arms + 0.12 * halo) * (0.08 + 2.35 * patches ** 2)
  const opacity =
    envelope * (0.12 + 0.25 * arms + 0.78 * dust) * Math.max(0.02, 0.86 + 0.86 * lanes + 0.68 * grains)
  const along = -x * cos(30 * rad) + y * sin(30 * rad)
  const across = x * sin(30 * rad) + y * cos(30 * rad)
  const bar = exp(-0.5 * ((along / 2.5) ** 2 + (across / 0.81) ** 2)) * smooth((5.5 - r) / 1.7)
  const bulge = 0.37 * bar + 0.47 * exp((-r * r) / 3.3) + 0.15 * exp((-r * r) / 0.2)
  // Square-root encoding retains structure in the faint outer disk.
  field[i] = Math.round(255 * sqrt(clamp(old)))
  field[i + 1] = Math.round(255 * sqrt(clamp(young)))
  field[i + 2] = Math.round(255 * sqrt(clamp(opacity)))
  field[i + 3] = Math.round(255 * sqrt(clamp(bulge)))
}
for (let y = 0; y < side; y++)
  for (let x = 0; x < side; x++)
    density(span * ((x + 0.5) / side - 0.5), span * ((y + 0.5) / side - 0.5), 4 * (x + y * side))

// Draw tracers with real depth for parallax while passing through the disk.
// A denser sample near the Sun provides detail at intermediate zoom levels.
const count = 220000
const data = Buffer.alloc(8 * count)
let i = 0
while (i < count) {
  const near = i < 25000
  const width = near ? 4.5 : span
  const x = (random() - 0.5) * width - (near ? 8.2 : 0),
    y = (random() - 0.5) * width
  const index = 4 * (floor((x / span + 0.5) * side) + side * floor((y / span + 0.5) * side))
  const old = (field[index] / 255) ** 2
  const young = (field[index + 1] / 255) ** 2
  const b = (field[index + 3] / 255) ** 2
  const density = 0.32 * old + 1.1 * young + 0.16 * b
  if (random() > density) continue
  const blue = random() * density < 1.1 * young
  const z = sqrt(-2 * log(1 - random())) * cos(random() * tau) * (blue ? 0.12 : 0.38)
  const dist = Math.hypot(x + 8.2, y, z)
  if (near && random() > smooth((2.25 - dist) / 1.4)) continue
  const j = 8 * i++
  data.writeInt16LE(Math.round(1000 * x), j)
  data.writeInt16LE(Math.round(1000 * y), j + 2)
  data.writeInt16LE(Math.round(1000 * z), j + 4)
  data[j + 6] = Math.round(255 * (blue ? 0.63 + 0.37 * random() : 0.61 * random()))
  data[j + 7] = Math.round(127 * random() ** 3) + (near ? 128 : 0)
}
const bytes = gzipSync(Buffer.concat([field, data]), { level: 7 })
writeFileSync(new URL('model.bin.gz', directory), bytes)
console.log({ side, count, bytes: bytes.length })
