import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseNoaa } from './noaa'
import type { Snapshot } from './types'

// First GOES-18 flare in the December 20, 2026 response. Unused ratio fields are omitted.
const row = {
  begin_time: '2026-12-13T14:13:00Z',
  max_time: '2026-12-13T14:36:00Z',
  max_class: 'C1.3',
  max_xrlong: 1.3278776123115676e-6,
  end_time: '2026-12-13T15:07:00Z',
  satellite: 18,
}
const retrieval = Date.parse('2026-12-20T13:13:57Z')
const parse = (data: unknown, now = retrieval) => parseNoaa(JSON.stringify(data), now)

describe('NOAA SWPC primary GOES XRS', () => {
  it('keeps the original peak time, class and W/m² measurement even after a long quiet interval', () => {
    const [flare] = parse([row])
    expect(flare).toMatchObject({
      id: 'noaa:' + Date.parse(row.begin_time),
      source: 'noaa',
      kind: 'flare',
      target: 'sun',
      title: 'Солнечная вспышка C1.3',
      at: Date.parse(row.max_time),
      value: row.max_xrlong,
    })
    expect(flare.details).toContainEqual(['Прибор', 'GOES-18 · XRS'])
    expect(flare.details).toContainEqual(['Пиковый поток', '1,328 мкВт/м²'])
    expect(parse([])).toEqual([])
  })

  it('retains the same ID when the reported peak changes and allows an unknown end', () => {
    const [early] = parse([{ ...row, end_time: null }])
    const [revised] = parse([
      { ...row, max_time: '2026-12-13T14:50:00Z', max_class: 'X10.1', max_xrlong: 1.018e-3 },
    ])
    expect(early.id).toBe(revised.id)
    expect(early.at).toBeLessThan(revised.at)
    expect(early.details).toContainEqual(['Окончание', 'Нет данных'])
  })

  it('rejects duplicate, invalid, unordered, future and expired reports as a unit', () => {
    const later = { ...row, begin_time: '2026-12-13T14:14:00Z' }
    for (const data of [{}, [null], [row, row], [later, row], [row, {}]]) {
      expect(() => parse(data)).toThrow()
    }
    for (const fields of [
      { satellite: '18' },
      { max_time: '2026-12-13T14:36:00' },
      { max_time: '2026-11-31T14:36:00Z' },
      { max_time: '2026-12-13T14:12:00Z' },
      { end_time: '2026-12-13T14:35:00Z' },
      { max_class: 'C1.8' },
      { max_class: 'M1.3' },
      { max_class: '<a>' },
      { max_xrlong: null },
      { max_xrlong: '1.327e-6' },
      { max_xrlong: -1 },
    ]) {
      expect(() => parse([{ ...row, ...fields }])).toThrow()
    }
    expect(() => parse([row], Date.parse(row.max_time))).toThrow()
    expect(() => parse([row], retrieval + 86_400_000)).toThrow()
    expect(() => parse([row], NaN)).toThrow()
  })

  it('bundles unique events within the recorded seven-day window', () => {
    const snapshot: Snapshot = JSON.parse(readFileSync('public/events/noaa.json', 'utf8'))
    expect(snapshot.source).toBe('noaa')
    expect(new Set(snapshot.events.map((e) => e.id)).size).toBe(snapshot.events.length)
    for (const event of snapshot.events) {
      expect(event).toMatchObject({ source: 'noaa', kind: 'flare', target: 'sun' })
      expect(event.id).toMatch(/^noaa:\d+$/)
      expect(event.at).toBeGreaterThan(snapshot.fetchedAt - 7 * 86_400_000 - 900_000)
      expect(event.at).toBeLessThanOrEqual(snapshot.fetchedAt + 300_000)
      expect(event.value).toBeGreaterThan(0)
    }
  })
})
