import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decodeDeep, searchDeep, type DeepObject } from './deep'

const raw: unknown[][] = JSON.parse(readFileSync('public/deep/catalog/openngc.json', 'utf8'))
const objects = decodeDeep(raw)
const first = (query: string) => searchDeep(objects, query, 1)[0]

describe('OpenNGC snapshot', () => {
  it('covers the six display categories and the full Messier and Caldwell indexes', () => {
    const counts: Record<string, number> = {}
    const names = new Set<string>()
    for (const object of objects) {
      counts[object.kind] = (counts[object.kind] ?? 0) + 1
      names.add(object.designation)
      for (const alias of object.aliases) names.add(alias)
    }
    expect(counts).toEqual({
      galaxy: 10522,
      nebula: 433,
      open: 726,
      globular: 208,
      group: 270,
      other: 2,
    })
    for (let i = 1; i <= 110; i++) expect(names.has('M ' + i)).toBe(true)
    for (let i = 1; i <= 109; i++) expect(names.has('C ' + i)).toBe(true)
    expect(first('M40').type).toBe('**')
    expect(first('M73').type).toBe('Other')
    expect(first('M102').id).toBe('dso-m101')
    expect(first('NGC 5866').id).toBe('dso-ngc5866')
  })

  it('keeps J2000 degrees, angular axes, magnitude band and signed redshifts', () => {
    expect(first('Andromeda Galaxy')).toEqual({
      id: 'dso-m31',
      designation: 'M 31',
      type: 'G',
      kind: 'galaxy',
      constellation: 'And',
      aliases: ['NGC 224', 'Andromeda Galaxy', 'PGC 2557', 'UGC 454'],
      ra: 10.684791667,
      dec: 41.269055556,
      major: 177.83,
      minor: 69.66,
      angle: 35,
      mag: 3.44,
      band: 'V',
      redshift: -0.001,
      velocity: -300,
      morphology: 'Sb',
    })
    expect(first('IC3')).toMatchObject({ dec: -0.415222222, mag: 14.78, band: 'B' })
    expect(first('IC3322A').dec).toBeCloseTo(7 + 13 / 60, 8)
    expect(first('IC2105').angle).toBe(359)
    expect(first('NGC 6857').angle).toBeNull()
    expect(first('B33')).toMatchObject({ redshift: null, band: null, mag: null })
  })

  it('rejects incomplete or duplicate records and malformed data before display', () => {
    expect(() => decodeDeep(raw.slice(1))).toThrow(/Incomplete/)
    expect(() => decodeDeep([raw[1], ...raw.slice(1)])).toThrow(/Duplicate/)
    for (const [index, value] of [
      [2, 'unknown'],
      [3, 360],
      [4, -91],
      [6, 1e6],
      [7, 360],
      [9, 'X'],
    ] as const) {
      const bad = raw[0].slice()
      bad[index] = value
      expect(() => decodeDeep([bad, ...raw.slice(1)])).toThrow(/Invalid OpenNGC/)
    }
  })
})

describe('deep-sky search', () => {
  it('matches exact aliases before longer names and keeps numbered components distinct', () => {
    for (const query of ['М 031', 'Мессье 031', 'Messier-031', 'NGC 0224', 'UGC454', 'pgc 2557']) {
      expect(first(query).id).toBe('dso-m31')
    }
    expect(first('Pleiades').id).toBe('dso-m45')
    expect(first('Mel22').id).toBe('dso-m45')
    expect(first('Caldwell 080').id).toBe('dso-ngc5139')
    expect(first('Barnard 33').id).toBe('dso-b33')
    expect(first('IC434').id).toBe('dso-ic434')
    expect(first('NGC 651').id).toBe('dso-m76')
    expect(first('NGC 5834').id).toBe('dso-ngc5824')
    expect(first('NGC 454').kind).toBe('group')
    expect(first('NGC 0454 NED01').id).toBe('dso-ngc454ned01')
    expect(first('NGC 454W').id).toBe('dso-ngc454ned01')
    expect(first('NGC 454E').id).toBe('dso-ngc454ned02')
    expect(searchDeep(objects, 'IC1459').map((o) => o.id)).toEqual(['dso-ic1459'])
    expect(searchDeep(objects, '  ')).toEqual([])
    expect(searchDeep(objects, 'NGC', 3)).toHaveLength(3)
  })

  it('distinguishes a galaxy from its nucleus and respects asterisks in additional aliases', () => {
    const host = first('M87')
    const extra: DeepObject[] = [
      { ...host, id: 'dso-m87star', designation: 'Virgo A*', aliases: ['M87*'] },
      { ...host, id: 'dso-sgr', designation: 'Sagittarius A*', aliases: ['Sgr A*'] },
      host,
    ]
    expect(searchDeep(extra, 'М 87', 1)[0].id).toBe('dso-m87')
    expect(searchDeep(extra, 'М87*', 1)[0].id).toBe('dso-m87star')
    expect(searchDeep(extra, 'sgr a*', 1)[0].id).toBe('dso-sgr')
  })
})
