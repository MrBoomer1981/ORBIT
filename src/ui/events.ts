import { ChevronRight, Radio } from 'lucide'
import { byId as $, esc, icon } from './layout'
import type { SimulationClock } from '../engine/time'
import { day, feeds, utcDay } from '../monitor/archive'
import { calendar } from '../monitor/calendar'
import { EventMonitor } from '../monitor/monitor'
import type { Notice } from '../monitor/alerts'
import type { Kind, SpaceEvent } from '../monitor/types'
import {
  changeLog,
  controls,
  details,
  type Entry,
  header,
  histogram,
  listItem,
  preferences,
  stamp,
  statusLine,
  sources,
} from './eventMarkup'

export class EventPanel {
  private monitor: EventMonitor
  private tab = 0
  private startDay = 0
  private filter = 0
  private selectedDay?: number
  private active?: Entry
  private limit = 80
  private lastView = ''
  private nativeError = false
  private pending: Notice[] = []
  private delivery = 0
  constructor(
    private clock: SimulationClock,
    private show: () => boolean,
    private visit: (e: SpaceEvent) => void,
    private toast: (text: string) => void,
    private qa: boolean,
  ) {
    this.monitor = new EventMonitor(
      () => this.update(),
      (n) => this.notify(n),
      qa ? undefined : window.orbit?.events,
      undefined,
      qa,
    )
    $('events').onclick = () => {
      if (this.show()) this.switch(this.monitor.unread ? 3 : 0)
    }
    $('event-summary').onclick = () => this.open(0)
    window.orbit?.onInbox(() => this.open(3))
    window.orbit?.onNotifyFailed(() => this.failed())
  }

  async start() {
    await this.monitor.start()
    setInterval(() => this.monitor.tick(), 30000)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.monitor.tick()
    })
  }
  private get visible() {
    return $('panel').dataset.for === 'events'
  }
  private open(tab: number) {
    if ($('hud').classList.contains('clean')) $('show').click()
    if (!this.visible) this.show()
    this.switch(tab)
  }
  private switch(tab: number) {
    this.tab = tab
    this.selectedDay = undefined
    this.filter = 0
    if (tab === 1) this.startDay = utcDay(this.clock.read())
    if (tab === 3) {
      this.monitor.prefs.readAt = Date.now()
      this.monitor.savePreferences()
      this.badge()
    }
    $('content').innerHTML = header(tab, this.monitor.unread)
    $('panel').scrollTop = 0
    for (const b of $('event-tabs').querySelectorAll<HTMLButtonElement>('button'))
      b.onclick = () => this.switch(Number(b.dataset.section))
    this.reset()
  }
  private failed() {
    this.nativeError = true
    this.toast('Системное уведомление недоступно · Событие сохранено в ORBIT')
  }
  private notify(notices: Notice[]) {
    this.pending.push(...notices)
    if (this.delivery) return
    this.delivery = window.setTimeout(() => this.flush(), 2200)
  }
  private flush() {
    this.delivery = 0
    const notices = this.pending.splice(0)
    const n = notices[0]
    const label =
      n.reason === 'reminder'
        ? 'Напоминание'
        : n.reason === 'update'
          ? 'Обновление'
          : sources[n.event.source]
    const text =
      label +
      ' · ' +
      n.event.title.slice(0, 100) +
      ' · ' +
      stamp(n.event.at) +
      ' UTC' +
      (notices.length > 1 ? ' · ещё ' + (notices.length - 1) : '')
    this.toast(text)
    if (this.monitor.prefs.native && !this.qa)
      void window.orbit
        ?.notify(text)
        .then((ok) => {
          if (!ok) this.failed()
        })
        .catch(() => this.failed())
  }
  private badge() {
    if (this.visible && this.tab === 3 && !document.hidden && this.monitor.unread) {
      this.monitor.prefs.readAt = Date.now()
      this.monitor.savePreferences()
    }
    const count = this.monitor.unread
    if ($('event-unread')) $('event-unread').textContent = count ? String(count) : ''
    $('events').querySelector('i')!.hidden = !count
    $('events').title = 'События · E' + (count ? ' · Новых уведомлений ' + count : '')
  }
  private update() {
    const m = this.monitor
    this.badge()
    const now = Date.now()
    const last = m.events[0]
    const view = [
      m.ready,
      ...feeds.map((id) => m.sources[id].data.fetchedAt),
      utcDay(now),
      m.prefs.notices[0]?.delivered,
      m.prefs.reminders.length,
    ].join('/')
    if (view !== this.lastView) {
      const card = last
        ? `<span><small>${sources[last.source]} · ${stamp(last.at, true)} UTC</small><b>${esc(last.title)}</b></span>`
        : '<span>События · E</span>'
      $('event-summary').innerHTML = icon(Radio, 18) + card + icon(ChevronRight, 16)
      this.lastView = view
      if (this.visible) this.draw()
    }
    if (this.visible) this.status()
  }
  private status() {
    const m = this.monitor
    $('event-sources').innerHTML = statusLine(m, Date.now())
    const refresh = $('refresh-events')
    if (refresh)
      refresh.onclick = () => {
        for (const id of feeds) void m.refresh(id, true)
      }
  }
  private reset() {
    this.active = undefined
    this.limit = 80
    this.draw(true)
  }
  private draw(reset = false) {
    const m = this.monitor,
      now = Date.now()
    const events = m.events
    const until = Math.min(now, Math.max(...feeds.map((id) => m.sources[id].data.fetchedAt)))
    const list = $('event-list')
    const scroll = reset ? 0 : list.scrollTop
    $('event-columns').dataset.tab = String(this.tab)
    $('event-tools').innerHTML =
      (this.tab === 0 && until ? histogram(events, until, this.selectedDay) : '') +
      controls(this.tab, this.filter, this.selectedDay, this.startDay)
    this.tools()
    this.status()
    if (this.tab === 3) {
      this.settings()
      return
    }
    let entries: Entry[]
    if (this.tab === 1) {
      const kind = ['', 'phase', 'eclipse', 'planet'][this.filter]
      entries = calendar(this.startDay, this.startDay + 90 * day)
        .filter((e) => !kind || e.kind === kind)
        .map((event) => ({ event }))
    } else if (this.tab === 2) {
      entries = changeLog(m.history).filter(
        (item) =>
          !this.filter ||
          (this.filter === 1
            ? ['revision', 'update'].includes(item.reason!) ||
              (!!item.event.status && !item.event.revision)
            : item.reason === 'new'),
      )
    } else {
      const source = ['', 'noaa', 'gcn'][this.filter]
      entries = events
        .filter(
          (e) =>
            (!source || source === e.source) &&
            (this.selectedDay === undefined || utcDay(e.at) === this.selectedDay),
        )
        .map((event) => ({ event }))
    }
    let chosen = entries.findIndex(
      (v) => v.event.id === this.active?.event.id && v.recorded === this.active.recorded,
    )
    if (chosen < 0) chosen = 0
    this.limit = Math.max(this.limit, chosen + 1)
    list.innerHTML =
      entries
        .slice(0, this.limit)
        .map((e, i) => listItem(e, i, i === chosen))
        .join('') + (entries.length > this.limit ? '<button id="event-more">Показать ещё</button>' : '')
    if (!entries.length) {
      list.innerHTML = '<p>' + (!m.ready ? 'Загрузка…' : 'Нет записей для выбранного фильтра') + '</p>'
      $('event-detail').innerHTML =
        '<p>' +
        (this.tab === 1
          ? 'Выберите другой диапазон дат.'
          : this.tab === 2
            ? 'Здесь появятся изменения после обновления источников.'
            : 'Доступны только данные, полученные от источников.') +
        '</p>'
      this.active = undefined
      return
    }
    if ($('event-more'))
      $('event-more').onclick = () => {
        this.limit += 80
        this.draw()
      }
    const select = (index: number) => {
      list.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
      list.querySelector('[data-entry="' + index + '"]')!.setAttribute('aria-pressed', 'true')
      this.detail(entries[index])
    }
    list
      .querySelectorAll<HTMLButtonElement>('[data-entry]')
      .forEach((el, i) => (el.onclick = () => select(i)))
    this.detail(entries[chosen])
    list.scrollTop = scroll
  }
  private tools() {
    const bar = $('event-tools')
    for (const b of bar.querySelectorAll<HTMLButtonElement>('[data-filter]'))
      b.onclick = () => {
        this.filter = Number(b.dataset.filter)
        this.reset()
      }
    for (const b of bar.querySelectorAll<HTMLButtonElement>('[data-day]'))
      b.onclick = () => {
        const d = Number(b.dataset.day)
        this.selectedDay = d === this.selectedDay ? undefined : d
        this.reset()
      }
    if ($('reset-day'))
      $('reset-day').onclick = () => {
        this.selectedDay = undefined
        this.reset()
      }
    if (this.tab === 1) {
      const setDate = (t: number) => {
        if (Number.isFinite(t))
          this.startDay = utcDay(Math.max(Date.UTC(1800, 0), Math.min(Date.UTC(2201, 0) - day, t)))
        this.reset()
      }
      for (const b of bar.querySelectorAll<HTMLButtonElement>('[data-shift]'))
        b.onclick = () => setDate(this.startDay + Number(b.dataset.shift) * 90 * day)
      const date = $('event-start') as HTMLInputElement
      date.onchange = () => {
        if (date.validity.valid && date.value) setDate(date.valueAsNumber)
      }
      $('real-day').onclick = () => setDate(Date.now())
    }
  }
  private detail(item: Entry) {
    const detail = $('event-detail')
    this.active = item
    const e = item.event
    detail.innerHTML = details(item, this.monitor, Date.now(), !!window.orbit && !this.qa)
    detail.scrollTop = 0
    $('event-go').onclick = () => this.visit(e)
    if ($('open-source'))
      $('open-source').onclick = () =>
        void window.orbit?.citation(e.id).catch(() => this.toast('Не удалось открыть источник'))
    if ($('remind'))
      $('remind').onclick = () => {
        const p = this.monitor.prefs
        const index = p.reminders.findIndex((v) => v.id === e.id)
        if (index >= 0) p.reminders.splice(index, 1)
        else if (p.reminders.length >= 100) {
          this.toast('Лимит напоминаний · 100')
          return
        } else p.reminders.push(e)
        this.monitor.savePreferences()
        this.monitor.tick()
        this.detail(item)
      }
  }
  private settings() {
    const m = this.monitor,
      p = m.prefs,
      list = $('event-list'),
      detail = $('event-detail')
    const top = list.scrollTop
    list.innerHTML =
      preferences(p, !!window.orbit) +
      (this.nativeError ? '<p>Системные уведомления недоступны. Проверьте настройки macOS.</p>' : '')
    list.scrollTop = top
    const store = () => {
      m.savePreferences()
      m.tick()
    }
    list.querySelectorAll<HTMLInputElement>('[data-pref]').forEach((el) => {
      el.onchange = () => {
        const key = el.dataset.pref as Kind | 'native'
        if (key === 'native') p.native = el.checked
        else if (el.checked) p.enabled[key] = Date.now()
        else delete p.enabled[key]
        store()
      }
    })
    for (const key of ['threshold', 'lead'] as const) {
      const select = $(key) as HTMLSelectElement
      select.onchange = () => {
        p[key] = Number(select.value)
        store()
      }
    }
    const scheduled = p.reminders
      .filter((e) => e.at >= Date.now() && !p.notices.some((n) => n.event.id === e.id))
      .sort((a, b) => a.at - b.at)
    const records: Entry[] = [...scheduled.map((event) => ({ event })), ...p.notices]
    const group = (title: string, entries: Entry[], offset: number, empty: string) =>
      '<b class="event-group">' +
      title +
      ' · ' +
      entries.length +
      '</b>' +
      (entries.map((v, i) => listItem(v, i + offset, false)).join('') || '<p>' + empty + '</p>')
    detail.innerHTML =
      group(
        'Разовые напоминания',
        records.slice(0, scheduled.length),
        0,
        'Выберите событие в календаре и нажмите «Напомнить».',
      ) +
      group(
        'Полученные уведомления',
        p.notices,
        scheduled.length,
        'Здесь появятся сообщения по вашим подпискам.',
      ) +
      '<p>Время UTC · Уведомления о вспышках и циркулярах поступают после обновления ленты. Возможны пропуски и задержки.</p>'
    detail.querySelectorAll<HTMLButtonElement>('[data-entry]').forEach((el, i) => {
      el.onclick = () => {
        const item = records[i]
        if (item.event.source === 'calendar') {
          this.switch(1)
          this.startDay = utcDay(item.event.at)
        } else this.switch(0)
        this.active = { event: item.event }
        this.draw(true)
        const row = $('event-list').querySelector<HTMLElement>('[aria-pressed=true]')
        if (this.active?.event.id !== item.event.id) this.detail(item)
        else row?.scrollIntoView({ block: 'nearest' })
      }
    })
  }
}
