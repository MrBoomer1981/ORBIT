import { describe, expect, it } from 'vitest'
import { calendar } from './calendar'

// Independent reference times, definitions and tolerances in docs/calendar.md.
describe('Offline astronomical calendar', () => {
  it('matches the USNO primary phases during one lunation', () => {
    const phases = calendar(Date.parse('2024-04-06'), Date.parse('2024-05-04')).filter(
      (e) => e.kind === 'phase',
    )
    expect(phases.map((e) => e.title)).toEqual([
      'Новолуние',
      'Первая четверть',
      'Полнолуние',
      'Последняя четверть',
    ])
    const utc = ['2024-04-08T18:21Z', '2024-04-15T19:13Z', '2024-04-23T23:49Z', '2024-05-01T11:27Z']
    for (const [i, event] of phases.entries()) {
      expect(event.target).toBe('moon')
      expect(Math.abs(event.at - Date.parse(utc[i]))).toBeLessThan(60000)
    }
  })

  it('keeps global greatest eclipse separate from new moon and agrees with NASA GSFC', () => {
    const [solar, moon] = calendar(Date.parse('2024-04-08'), Date.parse('2024-04-09'))
    expect(solar).toMatchObject({ kind: 'eclipse', target: 'earth', title: 'Полное солнечное затмение' })
    expect(Math.abs(solar.at - Date.parse('2024-04-08T18:17:15.400Z'))).toBeLessThan(30000)
    expect(solar.details).toContainEqual([
      'Ось тени',
      expect.stringMatching(/25,3° с\. ш\. · 104,[12]° з\. д\./),
    ])
    expect(moon.kind).toBe('phase')
    expect(moon.at - solar.at).toBeGreaterThan(180000)
  })

  it('matches the NASA GSFC total lunar eclipse and omits the axis for a partial solar eclipse', () => {
    const [lunar, solar] = calendar(Date.parse('2025-03-01'), Date.parse('2025-04-01')).filter(
      (e) => e.kind === 'eclipse',
    )
    expect(lunar).toMatchObject({ target: 'moon', title: 'Полное лунное затмение' })
    expect(Math.abs(lunar.at - Date.parse('2025-03-14T06:58:41.700Z'))).toBeLessThan(30000)
    expect(solar.title).toBe('Частное солнечное затмение')
    expect(solar.details.some(([key]) => key === 'Ось тени')).toBe(false)
  })

  // (c) NAOJ, 2026 events in UT+9 converted to UTC.
  it.each([
    ['venus', 'Верхнее соединение Венеры', '2026-01-06T16:36Z'],
    ['mars', 'Соединение Марса', '2026-01-09T11:41Z'],
    ['jupiter', 'Противостояние Юпитера', '2026-01-10T08:42Z'],
    ['mercury', 'Нижнее соединение Меркурия', '2026-03-07T11:02Z'],
    ['neptune', 'Противостояние Нептуна', '2026-09-26T01:36Z'],
  ])('matches geocentric longitude events for %s', (target, title, iso) => {
    const utc = Date.parse(iso)
    const events = calendar(utc - 3600000, utc + 3600000)
    const planet = events.find((e) => e.kind === 'planet' && e.target === target)
    expect(planet?.title).toBe(title)
    expect(Math.abs(planet!.at - utc)).toBeLessThan(6 * 60000)
  })

  it('maintains order and stable IDs across a year change and split date ranges', () => {
    const start = Date.parse('2026-12-01')
    const end = Date.parse('2027-03-01')
    const events = calendar(start, end)
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length)
    expect(events.every((e, i) => e.source === 'calendar' && (!i || e.at > events[i - 1].at))).toBe(true)
    const boundary = events.find((e) => e.id === 'calendar:planet:mercury:2027-01-01')!
    expect(calendar(boundary.at, boundary.at + 1)).toEqual([boundary])
    expect([...calendar(start, boundary.at), ...calendar(boundary.at, end)]).toEqual(events)
  })

  it('respects clock bounds and returns no events for empty or invalid ranges', () => {
    for (const year of [1800, 2200]) {
      const start = Date.UTC(year, 0, 1)
      const end = Date.UTC(year + 1, 0, 1)
      const events = calendar(start, end)
      expect(events.length).toBeGreaterThan(60)
      expect(events.every((e) => e.at >= start && e.at < end)).toBe(true)
    }
    expect(calendar(Date.UTC(1799, 0, 1), Date.UTC(1800, 0, 1))).toEqual([])
    expect(calendar(Date.UTC(2201, 0, 1), Date.UTC(2202, 0, 1))).toEqual([])
    expect(calendar(NaN, 0)).toEqual([])
    expect(calendar(0, 0)).toEqual([])
    expect(calendar(1, 0)).toEqual([])
  })
})
