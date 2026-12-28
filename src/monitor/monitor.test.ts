import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cadence, day, minute } from './archive'
import { parseGcn } from './gcn'
import { EventMonitor, type FeedResponse, type Transport } from './monitor'
import { parseNoaa } from './noaa'
import type { Feed, Snapshot } from './types'

const { transport } = createRequire(import.meta.url)('../../desktop/feeds.cjs') as {
  transport(fetch: (url: string, init: RequestInit) => Promise<Response>): Transport
}
const now = Date.parse('2026-12-20T14:00:00Z')
const storage = new Map<string, string>()
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)
  storage.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Desktop feed transport', () => {
  it('decodes split UTF-8 bytes and reserves the provider before awaiting the first response', async () => {
    const data = new ReadableStream({
      start(controller) {
        controller.enqueue(Uint8Array.of(0xd0))
        controller.enqueue(Uint8Array.of(0x90))
        controller.close()
      },
    })
    const fetch = vi.fn(async () => new Response(data))
    const get = transport(fetch)
    const first = get('noaa')
    expect(await get('noaa')).toEqual({ error: 'limited', retryAt: now + cadence.noaa / 2 })
    expect(await first).toEqual({ text: 'А' })
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('only requests the fixed product URLs and does not forward credentials or redirects', async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response('', { status: 404 }))
    const get = transport(fetch)
    await expect(get('https://example.org/' as Feed)).rejects.toThrow()
    for (const id of ['noaa', 'gcn'] as const) {
      expect(await get(id)).toEqual({ error: 'http', retryAt: now + day })
      expect(await get(id)).toEqual({ error: 'limited', retryAt: now + day })
    }
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://services.swpc.noaa.gov/json/goes/primary/xray-flares-7-day.json',
      'https://gcn.nasa.gov/circulars.atom',
    ])
    for (const [, init] of fetch.mock.calls) {
      expect(init).toMatchObject({ redirect: 'error', credentials: 'omit', cache: 'no-store' })
      expect(init.signal).toBeInstanceOf(AbortSignal)
    }
  })

  it('honors seconds and HTTP dates in Retry-After independently for each provider', async () => {
    const fetch = vi.fn(async (url: string) => {
      const delay = url.includes('nasa.gov') ? new Date(now + day).toUTCString() : '3600'
      return new Response(null, { status: 429, headers: { 'Retry-After': delay } })
    })
    const get = transport(fetch)
    expect(await get('gcn')).toEqual({ error: 'limited', retryAt: now + day })
    expect(await get('noaa')).toEqual({ error: 'limited', retryAt: now + 60 * minute })
    vi.setSystemTime(now + 60 * minute)
    await get('gcn')
    await get('noaa')
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(fetch.mock.calls[2][0]).toContain('swpc.noaa.gov')
  })

  it('bounds response size, rejects malformed UTF-8 and enforces a minimum interval on failure', async () => {
    for (const payload of [new Uint8Array(1024 * 1024 + 1), new Uint8Array([0xc3])]) {
      const fetch = vi.fn(async () => new Response(payload))
      const get = transport(fetch)
      const retryAt = now + cadence.noaa / 2
      expect(await get('noaa')).toMatchObject({ error: expect.any(String), retryAt })
      expect(await get('noaa')).toEqual({ error: 'limited', retryAt })
      expect(fetch).toHaveBeenCalledOnce()
    }
  })
})

const flare = {
  begin_time: '2026-12-20T12:00:00Z',
  max_time: '2026-12-20T12:10:00Z',
  end_time: '2026-12-20T12:20:00Z',
  max_class: 'M1.0',
  max_xrlong: 1.01e-5,
  satellite: 18,
}
const circular = { circularId: 20, subject: 'Test report', createdOn: now - 80 * minute }
const update = { ...flare, max_class: 'M1.2', max_xrlong: 1.23e-5 }
const response = (row: unknown) => ({ text: JSON.stringify([row]) })
const bundle = async (source: Feed): Promise<Snapshot> => {
  const fetchedAt = now - 60 * minute
  const events =
    source === 'noaa'
      ? parseNoaa(response(flare).text, fetchedAt)
      : parseGcn(response(circular).text, fetchedAt)
  return { source, fetchedAt, events }
}
const offline = async (): Promise<Snapshot> => {
  throw Error('Unavailable')
}

describe('Event monitor', () => {
  it('loads the bundles without a network bridge and preserves UTC order with no startup alerts', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      Response.json(await bundle(url.endsWith('gcn.json') ? 'gcn' : 'noaa')),
    )
    const alert = vi.fn()
    const monitor = new EventMonitor(vi.fn(), alert)
    await monitor.start()
    expect(monitor.ready).toBe(true)
    expect(monitor.events.map((e) => e.kind)).toEqual(['circular', 'flare'])
    expect(monitor.history.map((v) => v.reason)).toEqual(['import', 'import'])
    expect(await monitor.refresh('noaa', true)).toBe(false)
    expect(alert).not.toHaveBeenCalled()
  })

  it('ignores corrupt persisted state and rejects an invalid seed without losing the other source', async () => {
    storage.set('orbit:monitor:v1:noaa', '{')
    storage.set(
      'orbit:monitor:v1:gcn',
      JSON.stringify({ source: 'gcn', fetchedAt: now, editions: [null] }),
    )
    const monitor = new EventMonitor(vi.fn(), vi.fn(), undefined, async (id) => {
      const seed = await bundle(id)
      if (id === 'gcn') seed.fetchedAt = now + day
      return seed
    })
    await monitor.start()
    expect(monitor.events.map((e) => e.source)).toEqual(['noaa'])
    expect(monitor.sources.gcn.error).toBe('invalid')
  })

  it('persists an update with its previous edition and restores a separate provider cooldown on restart', async () => {
    const request = vi.fn<Transport>(async (id) =>
      id === 'noaa' ? response(update) : { error: 'http', retryAt: now + day },
    )
    const first = new EventMonitor(vi.fn(), vi.fn(), request, bundle)
    await first.start()
    expect(first.sources.noaa.origin).toBe('network')
    expect(first.sources.gcn).toMatchObject({ error: 'http', origin: 'bundled' })
    expect(first.events).toHaveLength(2)
    vi.setSystemTime(now + minute)
    const next = new EventMonitor(vi.fn(), vi.fn(), request, bundle)
    await next.start()
    expect(next.sources.noaa.origin).toBe('cache')
    expect(next.sources.gcn).toMatchObject({ error: 'limited', retry: now + day })
    expect(next.events).toEqual(first.events)
    expect(next.history).toEqual(first.history)
    expect(next.history.filter((e) => e.event.kind === 'flare').map((e) => e.event.value)).toEqual([
      update.max_xrlong,
      flare.max_xrlong,
    ])
    expect(await next.refresh('gcn', true)).toBe(false)
    expect(request).toHaveBeenCalledTimes(2)
    const recover = new EventMonitor(vi.fn(), vi.fn(), undefined, offline)
    await recover.start()
    expect(recover.events.map((e) => e.value)).toEqual([update.max_xrlong])
  })

  it('keeps the previous data on regression, malformed JSON or a transport exception and recovers', async () => {
    const request = vi.fn<Transport>(async (id) =>
      id === 'noaa' ? { text: '[]' } : response({ ...circular, circularId: 19 }),
    )
    const monitor = new EventMonitor(vi.fn(), vi.fn(), request, bundle)
    await monitor.start()
    expect(monitor.sources.noaa.error).toBe('invalid')
    expect(monitor.sources.gcn.error).toBe('invalid')
    const initial = monitor.history
    request.mockRejectedValueOnce(Error('Timeout')).mockResolvedValueOnce({ text: '{' })
    vi.setSystemTime(now + cadence.noaa)
    expect(await monitor.refresh('noaa')).toBe(false)
    expect(monitor.sources.noaa.error).toBe('connection')
    vi.setSystemTime(now + 2 * cadence.noaa)
    expect(await monitor.refresh('noaa')).toBe(false)
    expect(monitor.sources.noaa.error).toBe('invalid')
    expect(monitor.history).toEqual(initial)
    request.mockResolvedValueOnce(response(update))
    vi.setSystemTime(now + 3 * cadence.noaa)
    expect(await monitor.refresh('noaa')).toBe(true)
    expect(monitor.sources.noaa.error).toBeUndefined()
    expect(monitor.history).toHaveLength(3)
  })

  it('coalesces overlapping refreshes and separates manual and automatic polling intervals', async () => {
    let finish!: (result: FeedResponse) => void
    const pending = new Promise<FeedResponse>((resolve) => (finish = resolve))
    const request = vi.fn<Transport>((id) =>
      id === 'noaa' ? pending : Promise.resolve(response(circular)),
    )
    const monitor = new EventMonitor(vi.fn(), vi.fn(), request, bundle)
    expect(await monitor.refresh('noaa')).toBe(false)
    await monitor.start()
    expect(monitor.sources.noaa.loading).toBe(true)
    expect(await monitor.refresh('noaa', true)).toBe(false)
    finish(response(flare))
    await pending
    expect(monitor.sources.noaa.loading).toBe(false)
    expect(await monitor.refresh('noaa', true)).toBe(false)
    vi.setSystemTime(now + cadence.noaa / 2)
    expect(await monitor.refresh('noaa')).toBe(false)
    expect(await monitor.refresh('noaa', true)).toBe(true)
    vi.setSystemTime(now + cadence.noaa * 1.5)
    monitor.tick()
    expect(request.mock.calls.flat()).toEqual(['noaa', 'gcn', 'noaa', 'noaa'])
  })

  it('keeps the in-memory feed usable if local storage is unavailable', async () => {
    vi.stubGlobal('localStorage', undefined)
    const request: Transport = async (id) => response(id === 'noaa' ? update : circular)
    const monitor = new EventMonitor(vi.fn(), vi.fn(), request, bundle)
    await monitor.start()
    expect(monitor.persistence).toBe(false)
    expect(monitor.events.find((e) => e.source === 'noaa')?.value).toBe(update.max_xrlong)
  })

  it('keeps the unread inbox and a valid response if notification delivery throws', async () => {
    const request: Transport = async (id) => response(id === 'noaa' ? update : circular)
    const alert = vi.fn(() => {
      throw Error('Notifications unavailable')
    })
    const monitor = new EventMonitor(vi.fn(), alert, request, bundle)
    monitor.prefs.enabled.flare = now - day
    monitor.savePreferences()
    await monitor.start()
    expect(monitor.sources.noaa.error).toBeUndefined()
    expect(alert).toHaveBeenCalledOnce()
    expect(monitor.unread).toBe(1)
    const next = new EventMonitor(vi.fn(), alert, request, bundle)
    await next.start()
    expect(next.unread).toBe(1)
    expect(next.prefs.notices[0].event.value).toBe(update.max_xrlong)
    expect(alert).toHaveBeenCalledOnce()
  })
})
