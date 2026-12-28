import type { SpaceEvent } from './types'

const minute = 60_000
const week = 7 * 24 * 60 * minute
const scales: Record<string, number> = { A: 1e-8, B: 1e-7, C: 1e-6, M: 1e-5, X: 1e-4 }

function utc(value: unknown): number {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value))
    throw Error('Invalid SWPC timestamp')
  const ms = Date.parse(value)
  // Date.parse can roll invalid calendar days into the following month.
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== value.slice(0, -1) + '.000Z')
    throw Error('Invalid SWPC date')
  return ms
}

function clock(ms: number) {
  const iso = new Date(ms).toISOString()
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)} · ${iso.slice(11, 16)} UTC`
}

/** SWPC primary GOES XRS flare list. Peak time and flux can change after the first report. */
export function parseNoaa(text: string, fetchedAt: number): SpaceEvent[] {
  const rows: unknown = JSON.parse(text)
  if (!Number.isSafeInteger(fetchedAt) || !Array.isArray(rows) || rows.length > week / minute)
    throw Error('Invalid SWPC flare list')

  // A quiet interval can contain no flares. Check coverage against retrieval time, not the last peak.
  let previous = -Infinity
  return rows.map((row): SpaceEvent => {
    if (!row || typeof row !== 'object') throw Error('Invalid SWPC flare')
    const start = utc(row.begin_time)
    const at = utc(row.max_time)
    const end = row.end_time === null ? null : utc(row.end_time)
    if (
      start <= previous ||
      start < fetchedAt - week - 15 * minute ||
      start > at ||
      (end !== null && end < at) ||
      (end ?? at) > fetchedAt + 5 * minute
    )
      throw Error('Duplicate, unordered or out-of-window SWPC flare')
    previous = start

    const { max_class: label, max_xrlong: value, satellite } = row
    if (!Number.isInteger(satellite) || satellite < 1 || satellite > 99)
      throw Error('Invalid GOES satellite')
    if (typeof label !== 'string' || !/^[ABCMX]\d{1,3}\.\d$/.test(label))
      throw Error('Invalid GOES flare class')
    // The observed labels truncate to one decimal. Keep the full measurement for thresholds.
    const coefficient = Number(label.slice(1))
    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      (label[0] !== 'X' && (coefficient >= 10 || value >= 10 * scales[label[0]])) ||
      (label[0] !== 'A' && (coefficient < 1 || value < scales[label[0]])) ||
      Math.abs(value / scales[label[0]] - coefficient) > 0.100001
    )
      throw Error('Invalid GOES peak flux')

    return {
      id: `noaa:${start}`,
      source: 'noaa',
      kind: 'flare',
      target: 'sun',
      title: `Солнечная вспышка ${label}`,
      at,
      value,
      details: [
        ['Прибор', `GOES-${satellite} · XRS`],
        ['Диапазон', '0,1–0,8 нм'],
        ['Пиковый поток', `${(value * 1e6).toPrecision(4).replace('.', ',')} мкВт/м²`],
        ['Начало', clock(start)],
        ['Окончание', end === null ? 'Нет данных' : clock(end)],
      ],
    }
  })
}
