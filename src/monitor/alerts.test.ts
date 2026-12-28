import { it, expect, vi, afterEach } from 'vitest'
import { defaults, due, news, restoreAlerts } from './alerts'
import { day, minute, type Edition } from './archive'
import { calendar } from './calendar'
import { EventMonitor } from './monitor'
import { SimulationClock } from '../engine/time'

const [eclipse] = calendar(Date.parse('2024-04-08'), Date.parse('2024-04-09'))
const now = eclipse.at - 60 * minute
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('opts out by default and ignores past events even on wake', () => {
  const p = defaults()
  expect(due(p, [eclipse], now)).toHaveLength(0)
  p.enabled.eclipse = now
  expect(due(p, [eclipse], now - 1)).toHaveLength(0)
  expect(due(p, [eclipse], now)).toEqual([{ event: eclipse, delivered: now, reason: 'reminder' }])
  expect(due(p, [eclipse], eclipse.at + 1)).toHaveLength(0)
})

it('deduplicates calendar subscriptions, one-shot reminders and previously delivered events', () => {
  const p = defaults()
  p.lead = 1440
  p.reminders.push(eclipse)
  expect(due(p, [], eclipse.at - day)).toHaveLength(1)
  p.enabled.eclipse = now
  const alerts = due(p, [eclipse], now)
  expect(alerts).toHaveLength(1)
  p.notices = alerts
  expect(due(restoreAlerts(JSON.parse(JSON.stringify(p))), [eclipse], now + 1)).toHaveLength(0)
  expect(restoreAlerts({ ...p, reminders: [null] })).toEqual(defaults())
})

it('uses wall time independent of accelerated or paused simulation and does not replay on restart', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now - minute)
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key),
    setItem: (k: string, v: string) => data.set(k, v),
  })
  const callback = vi.fn()
  const create = () =>
    new EventMonitor(vi.fn(), callback, undefined, async () => {
      throw Error('offline')
    })
  const clock = new SimulationClock()
  const m = create()
  await m.start()
  m.prefs.enabled.eclipse = now - minute
  m.prefs.reminders.push(eclipse)
  clock.seek(eclipse.at)
  m.tick()
  expect(callback).not.toHaveBeenCalled()
  clock.speed(-604800)
  vi.setSystemTime(now)
  m.tick()
  expect(callback).toHaveBeenCalledOnce()
  const next = create()
  await next.start()
  next.tick()
  expect(next.unread).toBe(1)
  expect(callback).toHaveBeenCalledOnce()
})

it('filters editions by physical flux, subscription date, age, category and import status', () => {
  const p = defaults()
  const v: Edition = {
    reason: 'new',
    recorded: now,
    event: {
      kind: 'flare',
      at: now,
      source: 'noaa',
      id: 'noaa:' + now,
      title: 'Test',
      details: [],
      target: 'sun',
      value: 1e-5,
    },
  }
  expect(news(p, [v], now)).toHaveLength(0)
  p.enabled.flare = now
  expect(news(p, [v], now)).toHaveLength(1)
  expect(news(p, [{ ...v, event: { ...v.event, value: 9.9999e-6 } }], now)).toHaveLength(0)
  expect(news(p, [{ ...v, reason: 'import' }], now)).toHaveLength(0)
  expect(news(p, [v], now + day + 1)).toHaveLength(0)
  expect(news(p, [{ ...v, event: { ...v.event, at: now - 1 } }], now)).toHaveLength(0)
  expect(news(p, [{ ...v, reason: 'update' }], now)).toHaveLength(1)
})
