import {
  ArrowUpRight,
  Bell,
  BellCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eclipse,
  Moon,
  Orbit,
  Radio,
  RefreshCw,
  Sun,
  Telescope,
  History,
} from 'lucide'
import { esc, icon } from './layout'
import { daily, cadence, day, feeds, utcDay, type Edition } from '../monitor/archive'
import { leads, thresholds, type Preferences } from '../monitor/alerts'
import type { EventMonitor } from '../monitor/monitor'
import type { Kind, SpaceEvent } from '../monitor/types'

export type Entry = { event: SpaceEvent; recorded?: number; reason?: string }
export const sources = { gcn: 'NASA GCN', noaa: 'NOAA GOES', calendar: 'Astronomy Engine' }
export const labels = {
  phase: 'Фазы Луны',
  planet: 'Планеты',
  eclipse: 'Затмения',
  flare: 'Вспышки',
  circular: 'Циркуляры',
}
const symbols = { phase: Moon, planet: Orbit, eclipse: Eclipse, flare: Sun, circular: Radio }
const date = (t: number) => new Date(t).toISOString()
const short = (t: number) => date(t).slice(8, 10) + '.' + date(t).slice(5, 7)
export const stamp = (t: number, year = false) =>
  short(t) + (year ? '.' + date(t).slice(0, 4) : '') + ' · ' + date(t).slice(11, 16)
export const tabs = ['Лента', 'Календарь', 'История', 'Уведомления']
const symbolsTab = [Radio, CalendarDays, History, Bell]
const titles = {
  import: 'В архиве',
  new: 'Добавлено',
  update: 'Обновлено',
  reminder: 'Напоминание',
  revision: 'Правка GCN',
}
const status = (event: SpaceEvent) =>
  event.status === 'retraction' ? 'Отзыв' : event.status === 'correction' ? 'Исправление' : ''
const smallLabel = (e: SpaceEvent) =>
  e.source === 'calendar' ? labels[e.kind] : e.source === 'gcn' ? 'GCN ' + e.id.slice(4) : 'GOES'

export function header(tab: number, unread: number) {
  return (
    '<div id="event-tabs">' +
    tabs
      .map(
        (name, i) =>
          `<button data-section="${i}" aria-pressed="${tab === i}">${icon(symbolsTab[i], 16)}${name}${i === 3 ? '<span id="event-unread">' + (unread ? unread : '') + '</span>' : ''}</button>`,
      )
      .join('') +
    '</div><div id="event-tools"></div><div id="event-columns"><div id="event-list"></div><div id="event-detail"></div></div><div id="event-sources"></div>'
  )
}

export function histogram(events: SpaceEvent[], until: number, filter: number | undefined) {
  const { days, peak } = daily(events, until)
  const maximum = Math.max(1, ...days.map((d) => d.noaa + d.gcn))
  const gcn = days.reduce((a, d) => a + d.gcn, 0)
  const noaa = days.reduce((a, d) => a + d.noaa, 0)
  const cell = days
    .map((d) => {
      const total = d.gcn + d.noaa
      const info = short(d.at) + ' UTC · Вспышки ' + d.noaa + ' · Циркуляры ' + d.gcn
      return `<button data-day="${d.at}" title="${info}" aria-label="${info}" aria-pressed="${filter === d.at}">
    <span>${total || '–'}</span><i style="height:${(d.gcn / maximum) * 40}px"></i><i style="height:${(d.noaa / maximum) * 40}px"></i>
    <small>${short(d.at)}</small></button>`
    })
    .join('')
  return `<div id="event-chart">
   <div><b>Архив · ${short(days[0].at)} – ${short(days[6].at)}</b>
   <div class="event-totals"><span class="noaa">${noaa} <small>Вспышки</small></span><span class="gcn">${gcn} <small>Циркуляры</small></span></div></div>
   <div class="event-days">${cell}</div>
   <div class="event-peak"><span>Пик GOES</span><strong>${peak ? esc(peak.title.split(' ').pop()!) : '—'}</strong>
   <small>${peak ? stamp(peak.at) + ' UTC' : 'Нет измерений'}</small></div>
 </div>`
}
function segmented(labels: string[], selected: number) {
  return labels
    .map((text, i) => `<button data-filter="${i}" aria-pressed="${i === selected}">${text}</button>`)
    .join('')
}
export function controls(tab: number, filter: number, selectedDay: number | undefined, start: number) {
  if (tab === 1)
    return `<div class="event-filters">${segmented(['Все', labels.phase, labels.eclipse, labels.planet], filter)}
    <div class="range-control"><button data-shift="-1" aria-label="Назад на 90 дней">${icon(ChevronLeft, 16)}</button>
    <input id="event-start" type="date" min="1800-01-01" max="2200-12-31" aria-label="С даты, UTC" value="${date(start).slice(0, 10)}">
    <button data-shift="1" aria-label="Вперёд на 90 дней">${icon(ChevronRight, 16)}</button>
    <button id="real-day">Сегодня</button></div></div>
    <p>События с ${short(start)}.${date(start).slice(0, 4)} по ${short(Math.min(Date.UTC(2201, 0) - day, start + 89 * day))}.${date(Math.min(Date.UTC(2201, 0) - day, start + 89 * day)).slice(0, 4)} · UTC. Расчёт для Земли. Местная видимость зависит от точки наблюдения.</p>`
  if (tab === 2)
    return `<div class="event-filters">${segmented(['Все записи', 'Изменения', 'Новые'], filter)}</div>
   <p>История импорта и правок за 30 дней до последней загрузки. Время в списке относится к записи в архиве или правке GCN.</p>`
  if (tab === 3)
    return '<p>Подписки и напоминания работают, пока ORBIT открыт. Они используют часы компьютера и сохраняются на этом устройстве.</p>'
  return `<div class="event-filters">${segmented(['Все', 'Вспышки', 'Циркуляры'], filter)}
  ${selectedDay !== undefined ? `<button id="reset-day">${short(selectedDay)} UTC ×</button>` : ''}
  <small>Выберите день на графике · UTC</small></div>`
}

export function listItem(item: Entry, i: number, selected: boolean) {
  const e = item.event
  const prefix = item.reason ? titles[item.reason as keyof typeof titles] : status(e)
  return `<button class="${e.source}" data-entry="${i}" aria-pressed="${selected}">
   ${icon(symbols[e.kind], 18)}
   <span><small>${esc(smallLabel(e))}${prefix ? ' · ' + prefix : ''} <time>${stamp(item.recorded ?? e.at, new Date(item.recorded ?? e.at).getUTCFullYear() !== new Date().getUTCFullYear())}</time></small>
    <b>${esc(e.title)}</b></span></button>`
}

function rows(facts: [string, string][]) {
  return facts
    .map(([key, value]) => `<div class="row"><span>${esc(key)}</span><b>${esc(value)}</b></div>`)
    .join('')
}

export function details(item: Entry, monitor: EventMonitor, now: number, external: boolean) {
  const e = item.event,
    p = monitor.prefs
  const predicted = e.source === 'calendar'
  const isGCN = e.source === 'gcn'
  const correction = status(e)
  const archived = e.source !== 'calendar' && !monitor.sources[e.source].data.current.includes(e.id)
  const note = isGCN
    ? 'Предварительное сообщение. Время публикации может отличаться от времени наблюдения.'
    : predicted
      ? e.kind === 'planet'
        ? 'Время по видимым долготам. В сцене показаны геометрические положения.'
        : 'Расчётное время. Точность зависит от модели движения и шкалы времени.'
      : 'Измерение рентгеновского потока. На Солнце показана иллюстративная поверхность без привязки вспышки.'
  const label = isGCN ? 'Публикация' : predicted ? (e.at > now ? 'Прогноз' : 'Расчёт') : 'Пик вспышки'
  const citation = isGCN
    ? 'https://gcn.nasa.gov/circulars/' + e.id.slice(4)
    : 'https://www.swpc.noaa.gov/products/goes-x-ray-flux'
  const source = predicted
    ? sources[e.source]
    : external
      ? `<button id="open-source" title="${esc(citation)}">${sources[e.source]}${icon(ArrowUpRight, 15)}</button>`
      : `<span class="source-id">${esc(citation)}</span>`
  const subscribed = p.reminders.some((r) => r.id === e.id)
  const delivered = p.notices.some((n) => n.event.id === e.id)
  const reminder =
    predicted && e.at > now
      ? delivered
        ? '<p>Напоминание доставлено</p>'
        : p.enabled[e.kind] && !subscribed
          ? '<p>Включена подписка на эту категорию</p>'
          : `<button id="remind" aria-pressed="${subscribed}">${icon(subscribed ? BellCheck : Bell, 15)} ${subscribed ? 'Отменить напоминание' : 'Напомнить за ' + leadLabel(p.lead)}</button>${p.enabled[e.kind] ? '<p>Также включена подписка на эту категорию.</p>' : ''}`
      : ''
  const older =
    item.recorded === undefined
      ? undefined
      : monitor.history.find((v) => v.event.id === e.id && v.recorded < item.recorded!)
  const before =
    older && item.reason === 'update'
      ? `<div class="event-before">Предыдущая версия · ${stamp(older.recorded, true)} UTC</div><b>${esc(older.event.title)}</b>${rows([[label, stamp(older.event.at, true) + ' UTC'], ...older.event.details])}`
      : ''
  return `<article class="${e.source}"><div class="event-source">${source}${correction ? `<span>${correction}</span>` : ''}</div>
 <h3>${esc(e.title)}</h3>
 ${rows([[label, stamp(e.at, true) + ' UTC'], ...e.details])}
 ${e.revision ? rows([['Правка GCN', stamp(e.revision, true) + ' UTC']]) : ''}
 <p>${archived ? 'Архивная запись вне текущей выборки. ' : ''}${note}</p>
 <div class="event-actions"><button id="event-go">${icon(isGCN ? Clock3 : Telescope, 16)}${isGCN ? 'К моменту публикации' : predicted ? 'Открыть в сцене' : 'К Солнцу в момент пика'}</button>
 ${reminder}</div>${before}</article>`
}

export function changeLog(history: Edition[]): Entry[] {
  const result: Entry[] = [...history]
  for (const v of history) {
    if (v.event.revision && v.reason !== 'update')
      result.push({ event: v.event, recorded: v.event.revision, reason: 'revision' })
  }
  return result.sort((a, b) => b.recorded! - a.recorded!)
}

const leadLabel = (v: number) => (v === 15 ? '15 мин' : v === 1440 ? 'сутки' : v / 60 + ' ч')
export function preferences(p: Preferences, native: boolean) {
  const toggle = (key: Kind | 'native', name: string) =>
    `<label class="row">${name}<input type="checkbox" data-pref="${key}" ${(key === 'native' ? p.native : p.enabled[key]) ? 'checked' : ''}></label>`
  const menu = (key: 'lead' | 'threshold', label: string, values: number[], names: string[]) =>
    `<label class="row">${label}<select id="${key}">${values.map((v, i) => `<option value="${v}" ${p[key] === v ? 'selected' : ''}>${names[i]}</option>`).join('')}</select></label>`
  return `<div class="event-prefs"><b>Новые сообщения и правки</b>
 ${toggle('flare', 'Вспышки NOAA GOES')}
 ${menu('threshold', 'Минимальный класс', thresholds, ['Любой', 'C1.0', 'M1.0', 'X1.0'])}
 ${toggle('circular', 'Циркуляры NASA GCN')}
 <b>Напоминания по календарю</b>
 ${toggle('phase', 'Фазы Луны')}${toggle('eclipse', 'Затмения')}${toggle('planet', 'Соединения и противостояния')}
 ${menu('lead', 'Напоминать за', leads, leads.map(leadLabel))}
 ${native ? '<b>Доставка</b>' + toggle('native', 'Также в центр уведомлений macOS') + '<p>Показ зависит от настроек macOS.</p>' : ''}</div>`
}
export function statusLine(m: EventMonitor, now: number) {
  const stamps = feeds
    .map((source) => {
      const s = m.sources[source],
        at = s.data.fetchedAt
      const origin = { cache: 'Кэш', network: 'Проверено', bundled: 'Архив' }[s.origin]
      const label = s.loading
        ? 'Обновление…'
        : s.error
          ? { connection: 'Нет связи', http: 'Ошибка HTTP', invalid: 'Ошибка данных', limited: 'Пауза' }[
              s.error
            ]
          : !at
            ? 'Нет данных'
            : now - at > cadence[source] * 3
              ? 'Устарело'
              : origin
      const state = s.loading
        ? 'loading'
        : s.error || !at || now - at > cadence[source] * 3
          ? 'stale'
          : s.origin
      const hint = m.request && s.next > now ? 'Следующая проверка · ' + stamp(s.next) + ' UTC' : ''
      return `<div class="${state}" title="${hint}"><i></i>${sources[source]}<small>${label}${at ? ' · ' + stamp(at, utcDay(at) !== utcDay(now)) + ' UTC' : ''}</small></div>`
    })
    .join('')
  return `${stamps}${m.request ? `<button id="refresh-events" title="GOES каждые 15 минут · GCN каждый час" ${feeds.every((id) => m.sources[id].loading || m.sources[id].retry > now) ? 'disabled' : ''}>${icon(RefreshCw, 15)} Обновить</button>` : '<small>Автономно</small>'}${m.persistence ? '' : '<small>Не удалось сохранить данные на диске</small>'}`
}
