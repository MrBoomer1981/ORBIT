import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { LY } from '../render/nearby-points'
import { formatDistance, searchIndex, title } from './atlas-catalog'
import { alphaA, alphaB, trappist } from './exoplanets'
import { decodeNeighborhood } from './neighborhood'
import { proxima } from './star-names'
import { systemStories } from './system-stories'
import { companions, storyKeys, systemHost } from './systems'

it('keeps catalog IDs and Alpha Centauri components distinct across languages', () => {
  const source = 'gaia-5908372482296952064'
  const find = searchIndex([source, 'hyg-71453', proxima, 'hyg-71456'])
  expect(find('Alpha Centauri', 'ru')).toEqual(['hyg-71456', 'hyg-71453', proxima])
  expect(find('Альфа Центавра В', 'en')).toEqual(['hyg-71453'])
  expect(find('HYG 71456', 'ru')).toEqual(['hyg-71456'])
  expect(find('Gaia DR3 5853498713190525696', 'en')).toEqual([proxima])
  expect(title(source, 'ru')).toBe('Gaia DR3 5908372482296952064')
  expect(find(title(source, 'ru'), 'en')).toEqual([source])
  expect(formatDistance(4.246 * LY, 'ru')).toBe('4,25 св. года')
  expect(formatDistance(4.246 * LY, 'en')).toBe('4.25 ly')
})

it('links confirmed planets to their catalog stars and bilingual stories', () => {
  const rows = decodeNeighborhood(JSON.parse(readFileSync('public/stars/neighborhood.json', 'utf8')))
  const stars = new Set(rows.map(({ id }) => id))
  const find = searchIndex([...stars, ...companions.keys()])
  expect(systemHost('gaia-5908372482296952064')).toBeUndefined()
  expect(companions.size).toBe(9)
  for (const [star, letters] of [
    [alphaA, ''],
    [alphaB, ''],
    [proxima, 'db'],
    [trappist, 'bcdefgh'],
  ] as const) {
    const host = systemHost(star)!
    expect(stars.has(host.id)).toBe(true)
    expect(host.planets.map((p) => p.letter).join('')).toBe(letters)
    for (const p of host.planets) {
      expect(systemHost(p.id)).toBe(host)
      expect(p.minimumMass).toBe(star === proxima)
      if (star === proxima) expect(p.radius).toBeUndefined()
      else expect(p.radius?.value).toBeGreaterThan(0)
      expect(find(title(p.id, 'ru'), 'en')).toEqual([p.id])
      expect(find(title(p.id, 'en'), 'ru')).toEqual([p.id])
    }
    for (const key of [storyKeys.get(star)!, ...host.planets.map((p) => p.id)]) {
      const { ru, en } = systemStories[key]
      expect(ru.paragraphs.length).toBeGreaterThan(0)
      expect(en.paragraphs).toHaveLength(ru.paragraphs.length)
    }
  }
  expect(find('Проксима b', 'en')).toEqual(['proxima-b'])
  expect(find('Траппист-1 e', 'ru')).toEqual(['trappist-e'])
})
