import { describe, expect, it } from 'vitest'
import { decodeGaia, gaiaMotion, gaiaPosition, gaiaYears } from './gaia'

// ESA Gaia Archive, gaiadr3.gaia_source, retrieved 2026-12-19. Reference angles
// are COORD1 and COORD2 of EPOCH_PROP_POS(ra, dec, parallax, pmra, pmdec,
// radial_velocity, ref_epoch, target_epoch) from the same TAP query.
const reference = [
  {
    name: 'Barnard',
    id: '4472832130942575872',
    ra: 269.44850252543836,
    dec: 4.739420051112412,
    fields: [
      8.1939745,
      2.8336968,
      546.975939730948,
      0.040116355,
      -801.5509783684709,
      10362.394206546573,
      -110.46822,
      3099.6335,
      NaN,
      1.0848505,
    ],
    j2000: [269.452073428185, 4.693410457765956],
    j2100: [269.4296309391319, 4.982469162418688],
  },
  {
    name: 'Proxima',
    id: '5853498713190525696',
    ra: 217.39232147200883,
    dec: -62.67607511676666,
    fields: [
      8.984749,
      3.8045802,
      768.0665391873573,
      0.049872905,
      -3781.741008265163,
      769.4650146478623,
      -21.942726,
      2829.3542,
      NaN,
      0.97145325,
    ],
    j2000: [217.4289321239549, -62.67948924884185],
    j2100: [217.19992357080184, -62.65796310699368],
  },
]

function tile() {
  const buffer = new ArrayBuffer(64 * reference.length)
  reference.forEach(({ id, ra, dec, fields }, i) => {
    const row = new DataView(buffer, i * 64, 64)
    row.setBigUint64(0, BigInt(id), true)
    row.setFloat64(8, ra, true)
    row.setFloat64(16, dec, true)
    fields.forEach((value, j) => row.setFloat32(24 + j * 4, value, true))
  })
  return buffer
}

describe('Gaia DR3 tiles', () => {
  it('keeps exact IDs, units, signed parallaxes and missing values', () => {
    const buffer = tile()
    const row = new DataView(buffer)
    row.setFloat32(32, -0.5, true)
    const [first, second] = decodeGaia(buffer)
    expect(first).toMatchObject({
      id: reference[0].id,
      ra: reference[0].ra,
      dec: reference[0].dec,
      g: Math.fround(8.1939745),
      bpRp: Math.fround(2.8336968),
      parallax: -0.5,
      parallaxError: Math.fround(0.040116355),
      teff: Math.fround(3099.6335),
      luminosity: null,
      ruwe: Math.fround(1.0848505),
    })
    expect(second.id).toBe(reference[1].id)
  })

  it('rejects empty or truncated files, invalid data, repeated IDs and unsorted G', () => {
    expect(() => decodeGaia(new ArrayBuffer(0))).toThrow()
    expect(() => decodeGaia(tile().slice(0, -1))).toThrow()
    const corrupt = [
      (row: DataView) => row.setBigUint64(0, 0n, true),
      (row: DataView) => row.setBigUint64(64, BigInt(reference[0].id), true),
      (row: DataView) => row.setFloat64(8, 360, true),
      (row: DataView) => row.setFloat64(16, -91, true),
      (row: DataView) => row.setFloat32(24, NaN, true),
      (row: DataView) => row.setFloat32(24, 10, true),
      (row: DataView) => row.setFloat32(36, -1, true),
      (row: DataView) => row.setFloat32(44, Infinity, true),
    ]
    for (const change of corrupt) {
      const buffer = tile()
      change(new DataView(buffer))
      expect(() => decodeGaia(buffer)).toThrow()
    }
  })
})

describe('Gaia DR3 space motion', () => {
  const epoch = new Date('2016-01-01T11:58:32.733Z')
  const past = new Date('2000-01-01T11:58:44.562Z')
  // The application's forecast clock keeps TAI − UTC at 37 s.
  const future = new Date('2100-01-01T11:57:50.632Z')

  it('converts the simulation clock to Julian years from J2016.0 TCB', () => {
    expect(gaiaYears(past)).toBeCloseTo(-16, 9)
    expect(gaiaYears(epoch)).toBeCloseTo(0, 9)
    expect(gaiaYears(future)).toBeCloseTo(84, 9)
    expect(() => gaiaYears(new Date(NaN))).toThrow(RangeError)
  })

  it.each(reference)('matches ESA epoch propagation for $name within 0.1 mas', (expected) => {
    const star = decodeGaia(tile()).find((s) => s.id === expected.id)!
    for (const [date, angles] of [
      [past, expected.j2000],
      [future, expected.j2100],
    ] as const) {
      const { ra, dec, direction } = gaiaPosition(star, date)
      expect(Math.hypot(...direction)).toBeCloseTo(1, 13)
      expect(Math.hypot(ra - angles[0], dec - angles[1]) * 3600000).toBeLessThan(0.1)
    }
    const now = gaiaPosition(star, epoch)
    expect(now.distancePc).toBeCloseTo(1000 / star.parallax!, 10)
    expect(gaiaPosition(star, future).distancePc).toBeLessThan(now.distancePc!)
  })

  it('uses only significant positive parallaxes for perspective and distance', () => {
    const [star] = decodeGaia(tile())
    for (const parallax of [null, -50, 0, 9.99]) {
      const weak = { ...star, parallax, parallaxError: 1 }
      expect(gaiaPosition(weak, future).distancePc).toBeNull()
      expect(gaiaMotion(weak)).toEqual(gaiaMotion({ ...weak, radialVelocity: null }))
    }
    expect(gaiaPosition({ ...star, parallax: 10, parallaxError: 1 }, epoch).distancePc).toBeCloseTo(100)
  })

  it('keeps a fixed direction with missing motions and handles RA wrap near the pole', () => {
    const [star] = decodeGaia(tile())
    const fixed = { ...star, pmra: null, pmdec: null, radialVelocity: null }
    expect(gaiaPosition(fixed, past)).toEqual(gaiaPosition(fixed, future))
    const polar = { ...fixed, ra: 359.999, dec: 89.99, pmra: 500 }
    const position = gaiaPosition(polar, future)
    expect(position.ra).toBeGreaterThan(0)
    expect(position.ra).toBeLessThan(90)
    expect(position.dec).toBeLessThan(polar.dec)
  })
})
