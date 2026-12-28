import {
  type AstroTime,
  Body,
  Ecliptic,
  GeoMoon,
  GeoVector,
  KM_PER_AU,
  NextGlobalSolarEclipse,
  NextLunarEclipse,
  NextMoonQuarter,
  Search,
  SearchGlobalSolarEclipse,
  SearchLunarEclipse,
  SearchMoonQuarter,
  SearchRelativeLongitude,
  SiderealTime,
} from 'astronomy-engine'
import { astronomicalTime } from '../astro/time'
import type { EventTargetId, SpaceEvent } from './types'

const day = 86400000
const phases = ['Новолуние', 'Первая четверть', 'Полнолуние', 'Последняя четверть']
const eclipses = {
  total: 'Полное',
  annular: 'Кольцеобразное',
  partial: 'Частное',
  penumbral: 'Полутеневое',
}
const planets = [
  [Body.Mercury, 'mercury', 'Меркурия'],
  [Body.Venus, 'venus', 'Венеры'],
  [Body.Mars, 'mars', 'Марса'],
  [Body.Jupiter, 'jupiter', 'Юпитера'],
  [Body.Saturn, 'saturn', 'Сатурна'],
  [Body.Uranus, 'uranus', 'Урана'],
  [Body.Neptune, 'neptune', 'Нептуна'],
] as const

// Keep the event instant in TT and map it back to ORBIT's UTC scale.
function utc(time: AstroTime) {
  const offset = (time.tt - astronomicalTime(time.date).tt) * day
  return Math.round(time.date.getTime() + offset)
}

function event(
  kind: 'phase' | 'eclipse' | 'planet',
  target: EventTargetId,
  time: AstroTime,
  title: string,
  details: SpaceEvent['details'],
): SpaceEvent {
  const at = utc(time)
  const id = `calendar:${kind}:${target}:${new Date(at).toISOString().slice(0, 10)}`
  return { id, source: 'calendar', kind, at, title, details, target }
}

function coordinate(value: number, positive: string, negative: string) {
  return `${Math.abs(value).toFixed(1).replace('.', ',')}° ${value < 0 ? negative : positive}`
}

// Search expects a rising zero crossing. Wrap around the requested
// longitude difference to keep the residual continuous through 0°.
function alignment(body: Body, seed: AstroTime, delta: number, direction: 1 | -1) {
  const offset = (t: AstroTime) => {
    const lon = (b: Body) => Ecliptic(GeoVector(b, t, true)).elon
    return direction * (((lon(body) - lon(Body.Sun) - delta + 540) % 360) - 180)
  }
  return Search(offset, seed.AddDays(-1), seed.AddDays(1))
}

function lunarEvents(start: Date, end: number, out: SpaceEvent[]) {
  for (let q = SearchMoonQuarter(start); +q.time.date < end; q = NextMoonQuarter(q)) {
    // Refine the library quarter to include solar aberration.
    const delta = 90 * q.quarter
    const time = alignment(Body.Moon, q.time, delta, 1)
    if (!time) continue
    const km = Math.round(GeoMoon(time).Length() * KM_PER_AU)
    out.push(
      event('phase', 'moon', time, phases[q.quarter], [
        ['Разность долгот с Солнцем', `${delta}°`],
        ['От центра Земли', `${km.toLocaleString('ru-RU')} км`],
      ]),
    )
  }
  for (let e = SearchLunarEclipse(start); +e.peak.date < end; e = NextLunarEclipse(e.peak)) {
    const details: SpaceEvent['details'] = [
      ['Момент', 'Максимум затмения'],
      ['С учётом полутени', `≈ ${Math.round(2 * e.sd_penum)} мин`],
    ]
    if (e.sd_total > 0) details.push(['Полная фаза', `≈ ${Math.round(2 * e.sd_total)} мин`])
    out.push(event('eclipse', 'moon', e.peak, `${eclipses[e.kind]} лунное затмение`, details))
  }
  for (let e = SearchGlobalSolarEclipse(start); +e.peak.date < end; e = NextGlobalSolarEclipse(e.peak)) {
    const details: SpaceEvent['details'] = [
      ['Момент', 'Максимум на Земле'],
      ['Видимость', 'Зависит от места наблюдения'],
    ]
    if (e.latitude !== undefined && e.longitude !== undefined) {
      // Reorient the shadow axis for the UTC instant used by the scene.
      const scene = astronomicalTime(new Date(utc(e.peak)))
      const shift = 15 * (SiderealTime(e.peak) - SiderealTime(scene))
      const lon = ((e.longitude + shift + 540) % 360) - 180
      details.push([
        'Ось тени',
        `≈ ${coordinate(e.latitude, 'с. ш.', 'ю. ш.')} · ${coordinate(lon, 'в. д.', 'з. д.')}`,
      ])
    }
    out.push(event('eclipse', 'earth', e.peak, `${eclipses[e.kind]} солнечное затмение`, details))
  }
}

function planetaryEvents(start: Date, end: number, out: SpaceEvent[]) {
  for (const [body, target, name] of planets) {
    const inner = body === Body.Mercury || body === Body.Venus
    const titles = inner ? ['Нижнее соединение', 'Верхнее соединение'] : ['Противостояние', 'Соединение']
    for (const angle of [0, 180]) {
      const title = titles[angle === 0 ? 0 : 1]
      const delta = !inner && angle === 0 ? 180 : 0
      // The heliocentric alignment is a seed. Refine in apparent geocentric
      // longitude. Only superior conjunctions of inner planets cross upwards.
      const direction = inner && angle === 180 ? 1 : -1
      let seed = SearchRelativeLongitude(body, angle, start)
      while (+seed.date < end) {
        const time = alignment(body, seed, delta, direction)
        if (time) {
          const au = GeoVector(body, time, false).Length().toFixed(3).replace('.', ',')
          out.push(
            event('planet', target, time, `${title} ${name}`, [
              ['Разность долгот с Солнцем', `${delta}°`],
              ['От центра Земли', `${au} а. е.`],
            ]),
          )
        }
        seed = SearchRelativeLongitude(body, angle, seed.AddDays(1))
      }
    }
  }
}

const years = new Map<number, SpaceEvent[]>()

// Anchor each search to the same date so overlapping queries agree even
// at the millisecond boundary. Seeds and eclipse peaks can straddle Jan 1.
function yearEvents(year: number) {
  const cached = years.get(year)
  if (cached) return cached
  const start = Date.UTC(year, 0, 1)
  const end = Date.UTC(year + 1, 0, 1)
  const out: SpaceEvent[] = []
  lunarEvents(new Date(start - day), end + day, out)
  planetaryEvents(new Date(start - day), end + day, out)
  const events = out.filter((e) => e.at >= start && e.at < end).sort((a, b) => a.at - b.at)
  if (years.size >= 4) years.delete(years.keys().next().value!)
  years.set(year, events)
  return events
}

/** Global phenomena in [start, end), UTC milliseconds, clipped to the simulation clock. */
export function calendar(start: number, end: number): SpaceEvent[] {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return []
  const from = Math.max(1800, new Date(start).getUTCFullYear())
  const to = Math.min(2200, new Date(end - 1).getUTCFullYear())
  const out: SpaceEvent[] = []
  for (let year = from; year <= to; year++) {
    for (const e of yearEvents(year)) {
      if (e.at >= start && e.at < end) out.push(e)
    }
  }
  return out
}
