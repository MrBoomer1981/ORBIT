import type { Feed, Snapshot, SpaceEvent } from './types'

export const minute = 60_000
export const day = 1440 * minute
export const utcDay = (t: number) => Math.floor(t / day) * day
export const feeds: Feed[] = ['noaa', 'gcn']
export const cadence = { noaa: 15 * minute, gcn: 60 * minute }

export interface Edition {
  event: SpaceEvent
  recorded: number
  reason: 'import' | 'new' | 'update'
}
export interface Archive {
  source: Feed
  fetchedAt: number
  editions: Edition[] // Newest first. Preserve the actual data seen at each update.
  current: string[] // IDs covered by the most recent response.
}
export const empty = (source: Feed): Archive => ({ source, fetchedAt: 0, editions: [], current: [] })
export function latest(archive: Archive) {
  const events = new Map<string, SpaceEvent>()
  for (const { event } of archive.editions) if (!events.has(event.id)) events.set(event.id, event)
  return events
}

const isText = (x: unknown) => typeof x === 'string' && x.length > 0 && x.length <= 2048
export function validEvent(e: SpaceEvent) {
  return (
    !!e &&
    isText(e.id) &&
    isText(e.title) &&
    Number.isSafeInteger(e.at) &&
    e.at >= Date.UTC(1800, 0) &&
    e.at < Date.UTC(2201, 0) &&
    (e.revision === undefined ||
      (Number.isSafeInteger(e.revision) && e.revision >= e.at && e.revision < Date.UTC(2201, 0))) &&
    (e.status === undefined || e.status === 'correction' || e.status === 'retraction') &&
    Array.isArray(e.details) &&
    e.details.length <= 24 &&
    e.details.every((row) => Array.isArray(row) && row.length === 2 && row.every(isText)) &&
    (e.source === 'noaa'
      ? e.kind === 'flare' &&
        /^noaa:\d+$/.test(e.id) &&
        e.target === 'sun' &&
        Number.isFinite(e.value) &&
        e.value! > 0
      : e.source === 'gcn'
        ? e.kind === 'circular' && /^gcn:\d{1,8}$/.test(e.id) && e.target === undefined
        : e.source === 'calendar' &&
          ['phase', 'eclipse', 'planet'].includes(e.kind) &&
          /^(sun|earth|moon|mercury|venus|mars|jupiter|saturn|uranus|neptune)$/.test(e.target ?? ''))
  )
}

function validRecord(e: SpaceEvent, source: Feed, time: number) {
  return validEvent(e) && e.source === source && Math.max(e.at, e.revision ?? 0) <= time + 5 * minute
}
const limit = 1200
export function restoreArchive(raw: unknown, source: Feed, now: number): Archive {
  const a = raw as Archive
  if (
    !a ||
    a.source !== source ||
    !Number.isSafeInteger(a.fetchedAt) ||
    a.fetchedAt <= 0 ||
    a.fetchedAt > now + 5 * minute ||
    !Array.isArray(a.editions) ||
    a.editions.length > limit ||
    !a.editions.every(
      (v, i) =>
        v &&
        Number.isSafeInteger(v.recorded) &&
        v.recorded <= (i ? a.editions[i - 1].recorded : a.fetchedAt) &&
        ['import', 'new', 'update'].includes(v.reason) &&
        validRecord(v.event, source, v.recorded),
    ) ||
    !Array.isArray(a.current) ||
    (source === 'gcn' && !a.current.length) ||
    new Set(a.current).size !== a.current.length
  )
    return empty(source)
  const ids = latest(a)
  return a.current.every((id) => ids.has(id)) ? a : empty(source)
}

function same(a: SpaceEvent, b: SpaceEvent) {
  return (
    a.at === b.at &&
    a.title === b.title &&
    a.status === b.status &&
    a.revision === b.revision &&
    a.value === b.value &&
    JSON.stringify(a.details) === JSON.stringify(b.details)
  )
}

// One transaction per provider. A short rolling window never implies a retraction.
export function merge(a: Archive, snapshot: Snapshot, bundled = false) {
  const { source, fetchedAt, events } = snapshot
  if (
    source !== a.source ||
    !Number.isSafeInteger(fetchedAt) ||
    fetchedAt <= a.fetchedAt ||
    !Array.isArray(events) ||
    events.length > limit ||
    (source === 'gcn' && !events.length)
  )
    throw Error('Invalid event snapshot')
  const known = latest(a)
  const added: Edition[] = []
  const ids = new Set<string>()
  for (const event of events) {
    if (!validRecord(event, source, fetchedAt) || ids.has(event.id)) throw Error('Invalid feed entry')
    ids.add(event.id)
    const previous = known.get(event.id)
    if (previous && same(previous, event)) continue
    if (previous && (previous.revision ?? 0) > (event.revision ?? 0)) throw Error('Older revision')
    added.push({
      event,
      recorded: fetchedAt,
      reason: previous ? 'update' : bundled || !a.fetchedAt ? 'import' : 'new',
    })
  }
  if (source === 'noaa' && !bundled) {
    // SWPC may amend a start time, changing its key. Quarantine an empty
    // or severely truncated response, but preserve isolated changes in history.
    const expected = a.current.filter((id) => Number(id.slice(5)) > fetchedAt - 7 * day + 15 * minute)
    if (
      events.length < expected.length * 0.8 &&
      (events.length === 0 || expected.length - events.length > 1)
    )
      throw Error('Incomplete seven-day flare list')
  } else if (
    source === 'gcn' &&
    a.current.length &&
    Math.max(...events.map((e) => Number(e.id.slice(4)))) <
      Math.max(...a.current.map((id) => Number(id.slice(4))))
  ) {
    throw Error('Regressive GCN index')
  }
  added.sort((x, y) => y.event.at - x.event.at)
  const editions: Edition[] = []
  // Reserve space for current measurements before trimming old editions.
  const pending = new Set(ids)
  for (const item of [...added, ...a.editions]) {
    const required = pending.delete(item.event.id)
    if (required || (item.recorded >= fetchedAt - 30 * day && editions.length + pending.size < limit))
      editions.push(item)
  }
  return { archive: { source, fetchedAt, current: [...ids], editions }, added }
}

export function daily(events: SpaceEvent[], end: number) {
  const start = utcDay(end) - 6 * day
  const days = Array.from({ length: 7 }, (_, i) => ({ at: start + i * day, gcn: 0, noaa: 0 }))
  let peak: SpaceEvent | undefined
  for (const e of events) {
    const bin = days[Math.floor((e.at - start) / day)]
    if (!bin || e.source === 'calendar' || e.at > end) continue
    bin[e.source]++
    if (e.source === 'noaa' && (!peak || e.value! > peak.value!)) peak = e
  }
  return { days, peak }
}
