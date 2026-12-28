import {
  cadence,
  day,
  empty,
  feeds,
  latest,
  merge,
  minute,
  restoreArchive,
  type Archive,
} from './archive'
import { defaults, due, news, restoreAlerts, type Notice } from './alerts'
import { calendar } from './calendar'
import { parseGcn } from './gcn'
import { parseNoaa } from './noaa'
import type { Feed, Bundle } from './types'

export type FeedResponse =
  { text: string } | { retryAt: number; error: 'http' | 'connection' | 'limited' }
export type Transport = (source: Feed) => Promise<FeedResponse>

interface Provider {
  data: Archive
  origin: 'cache' | 'bundled' | 'network'
  loading: boolean
  next: number
  retry: number
  error?: 'http' | 'connection' | 'invalid' | 'limited'
}
const provider = (source: Feed): Provider => ({
  data: empty(source),
  origin: 'bundled',
  loading: false,
  next: 0,
  retry: 0,
})
const key = (name: string) => 'orbit:monitor:v1:' + name

async function local(source: Feed): Promise<Bundle> {
  const response = await fetch(import.meta.env.BASE_URL + 'events/' + source + '.json')
  if (!response.ok) throw Error('Missing local event list')
  return response.json()
}

export class EventMonitor {
  sources = { noaa: provider('noaa'), gcn: provider('gcn') }
  prefs = defaults()
  persistence = true
  ready = false
  constructor(
    private readonly changed: () => void,
    private readonly alert: (notices: Notice[]) => void,
    readonly request?: Transport,
    private readonly bundle = local,
    private readonly ephemeral = false,
  ) {}
  private read(name: string): unknown {
    if (this.ephemeral) return null
    try {
      return JSON.parse(localStorage.getItem(key(name)) ?? 'null')
    } catch {
      return null
    }
  }
  private store(name: string, data: unknown) {
    if (this.ephemeral) return
    try {
      localStorage.setItem(key(name), JSON.stringify(data))
    } catch {
      this.persistence = false
    }
  }
  savePreferences() {
    this.store('alerts', this.prefs)
  }

  async start() {
    this.prefs = restoreAlerts(this.read('alerts'))
    await Promise.all(
      feeds.map(async (source) => {
        const s = this.sources[source]
        const now = Date.now()
        const cache = restoreArchive(this.read(source), source, now)
        if (cache.fetchedAt) {
          s.data = cache
          s.origin = 'cache'
        }
        try {
          const seed = await this.bundle(source)
          if (
            !Number.isSafeInteger(seed.fetchedAt) ||
            seed.fetchedAt <= 0 ||
            seed.fetchedAt > now + 5 * minute
          )
            throw Error('Invalid snapshot date')
          if (
            seed.previous &&
            seed.previous.fetchedAt > s.data.fetchedAt &&
            seed.previous.fetchedAt < seed.fetchedAt
          ) {
            try {
              s.data = merge(s.data, seed.previous, true).archive
              s.origin = 'bundled'
            } catch {
              // An invalid earlier sample cannot prevent loading the newer sample.
            }
          }
          if (seed.fetchedAt > s.data.fetchedAt) {
            s.data = merge(s.data, seed, true).archive
            s.origin = 'bundled'
          }
        } catch {
          if (!s.data.fetchedAt) s.error = 'invalid'
        }
        const next = this.read(source + '-retry')
        if (
          typeof next === 'number' &&
          Number.isSafeInteger(next) &&
          next <= 8640000000000000 &&
          next > now
        ) {
          s.retry = next
          if (!s.data.fetchedAt || now - s.data.fetchedAt > cadence[source]) s.error = 'limited'
        }
        s.next = Math.max(s.retry, s.origin === 'cache' ? s.data.fetchedAt + cadence[source] : 0)
      }),
    )
    this.ready = true
    this.changed()
    this.tick()
  }

  get events() {
    return feeds.flatMap((id) => [...latest(this.sources[id].data).values()]).sort((a, b) => b.at - a.at)
  }
  get history() {
    return feeds
      .flatMap((id) => this.sources[id].data.editions)
      .sort((a, b) => b.recorded - a.recorded || b.event.at - a.event.at)
  }
  get unread() {
    return this.prefs.notices.filter((n) => n.delivered > this.prefs.readAt).length
  }
  private deliver(notices: Notice[]) {
    if (!notices.length) return
    this.prefs.notices = [...notices, ...this.prefs.notices].slice(0, 100)
    this.savePreferences()
    try {
      this.alert(notices)
    } catch {
      /* The in-app inbox remains available. */
    }
  }

  async refresh(source: Feed, manual = false) {
    const s = this.sources[source]
    if (!this.ready || !this.request || s.loading || Date.now() < (manual ? s.retry : s.next))
      return false
    s.loading = true
    this.changed()
    let parsing = false
    try {
      s.retry = Date.now() + cadence[source] / 2
      this.store(source + '-retry', s.retry)
      const result = await this.request(source)
      if ('error' in result) {
        s.error = result.error
        s.retry = Math.max(s.retry, result.retryAt)
        return false
      }
      parsing = true
      const fetchedAt = Date.now()
      const events = (source === 'noaa' ? parseNoaa : parseGcn)(result.text, fetchedAt)
      const { archive, added } = merge(s.data, { source, fetchedAt, events })
      s.data = archive
      s.origin = 'network'
      s.error = undefined
      this.store(source, archive)
      this.deliver(news(this.prefs, added, fetchedAt))
      return true
    } catch {
      s.error = parsing ? 'invalid' : 'connection'
      return false
    } finally {
      s.loading = false
      s.next = Math.max(Date.now() + cadence[source], s.retry)
      this.store(source + '-retry', s.retry)
      this.changed()
    }
  }

  // This scheduler always follows wall time, even while the scene is paused or reversed.
  tick() {
    if (!this.ready) return
    const now = Date.now()
    const p = this.prefs
    if (p.reminders.some((e) => e.at < now)) {
      p.reminders = p.reminders.filter((e) => e.at >= now)
      this.savePreferences()
    }
    const schedule =
      p.enabled.phase || p.enabled.planet || p.enabled.eclipse ? calendar(now, now + day + minute) : []
    this.deliver(due(p, schedule, now))
    for (const source of feeds) void this.refresh(source)
    this.changed()
  }
}
