import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { daily, day, empty, latest, merge, restoreArchive, utcDay } from './archive'
import type { Snapshot } from './types'

const sample = (name: string): Snapshot =>
  JSON.parse(readFileSync('public/events/' + name + '.json', 'utf8'))
const gcn = sample('gcn')
const solar = sample('noaa')
const first = merge(empty('gcn'), gcn, true).archive
const second = gcn.fetchedAt + 3600000
const corrected = { ...gcn.events[0], title: 'Corrected title', revision: second }
const next = { ...gcn, fetchedAt: second, events: [corrected, ...gcn.events.slice(1)] }

describe('Event editions', () => {
  it('retains the corrected Circular and closes the gap between the two recorded GCN samples', () => {
    const early = (gcn as import('./types').Bundle).previous!
    const state = merge(empty('gcn'), early, true).archive
    const combined = merge(state, gcn, true).archive
    expect([...latest(combined).keys()].sort()).toEqual(
      Array.from({ length: 13 }, (_, i) => 'gcn:' + (46528 + i)),
    )
    expect(latest(combined).get('gcn:46528')?.status).toBe('correction')
    expect(combined.current).toContain('gcn:46534')
    expect(combined.editions).toHaveLength(13)
  })
  it('uses the full UTC day including midnight and keeps publications separate from measurements', () => {
    const { days, peak } = daily([...gcn.events, ...solar.events], gcn.fetchedAt)
    expect(days).toHaveLength(7)
    expect(days.map((d) => d.noaa)).toEqual([6, 3, 2, 3, 8, 0, 0])
    expect(days.map((d) => d.gcn)).toEqual([0, 0, 0, 0, 0, 0, 10])
    expect(peak?.title).toMatch(/B9\.2$/)
    const start = utcDay(second) - 6 * day
    const boundary = daily(
      [start - 1, start, second, second + 1].map((at) => ({ ...corrected, at })),
      second,
    )
    expect(boundary.days.map((d) => d.gcn)).toEqual([1, 0, 0, 0, 0, 0, 1])
  })
  it('retains the previous edition, updates the current report once and does not count it twice', () => {
    const { archive, added } = merge(first, next)
    expect(added).toEqual([{ event: corrected, reason: 'update', recorded: second }])
    expect(latest(first).get(corrected.id)).toEqual(gcn.events[0])
    expect(latest(archive).get(corrected.id)).toEqual(corrected)
    expect(archive.editions).toHaveLength(first.editions.length + 1)
    expect(latest(archive).size).toBe(first.editions.length)
    expect(merge(archive, { ...next, fetchedAt: second + 1 }).added).toHaveLength(0)
    expect(() => merge(archive, { ...gcn, fetchedAt: second + 1 })).toThrow('Older revision')
  })
  it('keeps records that rotate out of the source window and trims old editions by ingestion time', () => {
    const fresh = { ...corrected, id: 'gcn:99999' }
    const { archive, added } = merge(first, { ...next, events: [fresh] })
    expect(latest(archive).size).toBe(gcn.events.length + 1)
    expect(added[0].reason).toBe('new')
    const after = merge(archive, { ...next, events: [fresh], fetchedAt: second + 31 * day })
    expect(after.archive.editions.map((e) => e.event)).toEqual([fresh])
    expect(after.added).toHaveLength(0)
  })
  it('rejects duplicate IDs, wrong source, partial snapshots and corrupt persisted data', () => {
    expect(() => merge(first, { ...next, events: [corrected, corrected] })).toThrow()
    expect(() => merge(first, solar)).toThrow()
    expect(() => merge(first, { ...next, events: [] })).toThrow()
    expect(() => merge(first, { ...next, events: [{ ...corrected, at: second + day }] })).toThrow()
    expect(restoreArchive(first, 'gcn', second)).toEqual(first)
    for (const bad of [
      { ...first, current: ['unknown'] },
      { ...first, current: null },
      { ...first, editions: [{ ...first.editions[0], event: { ...corrected, details: [[1]] } }] },
    ])
      expect(restoreArchive(bad, 'gcn', second)).toEqual(empty('gcn'))
  })
  it('allows isolated SWPC start corrections but rejects a truncated window', () => {
    const a = merge(empty('noaa'), solar, true).archive
    const amended = { ...solar, fetchedAt: second, events: solar.events.slice(0, -1) }
    const { archive } = merge(a, amended)
    expect(archive.current).toHaveLength(27)
    expect(latest(archive).size).toBe(28)
    expect(() => merge(a, { ...amended, events: amended.events.slice(-2) })).toThrow('Incomplete')
  })
  it('accepts a quiet week only after all previous GOES starts have rolled off', () => {
    const a = merge(empty('noaa'), solar, true).archive
    expect(() => merge(a, { ...solar, events: [], fetchedAt: second })).toThrow()
    const quiet = merge(a, { ...solar, events: [], fetchedAt: second + 7 * day })
    expect(quiet.archive.current).toHaveLength(0)
    expect(latest(quiet.archive).size).toBe(solar.events.length)
  })
})
