import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SimulationClock } from './time'

const utc = Date.UTC(2026, 11, 19, 9, 20, 6)

describe('SimulationClock', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: utc, toFake: ['Date', 'performance'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('starts on UTC, freezes on pause and resumes without accumulating paused time', () => {
    const clock = new SimulationClock()
    expect(clock.live).toBe(true)
    vi.advanceTimersByTime(1500)
    expect(clock.read()).toBe(utc + 1500)
    clock.toggle()
    expect(clock.live).toBe(false)
    expect(clock.playing).toBe(false)
    vi.advanceTimersByTime(30_000)
    expect(clock.read()).toBe(utc + 1500)
    clock.toggle()
    vi.advanceTimersByTime(250)
    expect(clock.read()).toBe(utc + 1750)
    expect(clock.live).toBe(false)
  })

  it('changes speed and direction continuously, including after a pause', () => {
    const clock = new SimulationClock()
    clock.speed(60)
    vi.advanceTimersByTime(2000)
    expect(clock.read()).toBe(utc + 120_000)
    clock.speed(-120)
    expect(clock.read()).toBe(utc + 120_000)
    vi.advanceTimersByTime(1500)
    expect(clock.read()).toBe(utc - 60_000)
    clock.toggle()
    vi.advanceTimersByTime(5000)
    clock.speed(0.25)
    expect(clock.playing).toBe(true)
    expect(clock.read()).toBe(utc - 60_000)
    vi.advanceTimersByTime(1000)
    expect(clock.read()).toBe(utc - 59_750)
  })

  it('seeks to a paused instant by default and ignores invalid timestamps', () => {
    const clock = new SimulationClock()
    const leapDay = Date.UTC(2024, 1, 29)
    clock.seek(leapDay)
    clock.seek(NaN, true)
    clock.seek(Infinity, true)
    vi.advanceTimersByTime(500)
    expect(clock.playing).toBe(false)
    expect(clock.read()).toBe(leapDay)
    clock.seek(leapDay, true)
    vi.advanceTimersByTime(500)
    expect(clock.read()).toBe(leapDay + 500)
  })

  it('clamps both explicit seeks and running time to the supported interval', () => {
    const clock = new SimulationClock()
    const first = Date.UTC(1800, 0, 1)
    const last = Date.UTC(2201, 0, 1) - 1
    clock.seek(first - 1000)
    expect(clock.read()).toBe(first)
    clock.seek(last + 1000)
    expect(clock.read()).toBe(last)
    clock.seek(last - 100, true)
    vi.advanceTimersByTime(200)
    expect(clock.read()).toBe(last)
    clock.seek(first + 100)
    clock.speed(-1)
    vi.advanceTimersByTime(200)
    expect(clock.read()).toBe(first)
  })

  it('resets a paused reverse simulation to the live wall clock and normal speed', () => {
    const clock = new SimulationClock()
    clock.speed(-600)
    vi.advanceTimersByTime(4000)
    clock.toggle()
    expect(clock.read()).toBe(utc - 2_400_000)
    clock.reset()
    expect(clock).toMatchObject({ live: true, playing: true, rate: 1 })
    expect(clock.read()).toBe(utc + 4000)
    vi.advanceTimersByTime(100)
    expect(clock.read()).toBe(Date.now())
  })
})
