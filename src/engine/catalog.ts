import {
  createPropagationWorker,
  GP_INTERVAL_MS,
  loadSatellites,
  refreshSatellites,
  type Catalog,
} from '../science/satellites'
import type { Observatory } from '../render/scene'

declare global {
  interface Window {
    orbit?: {
      events: import('../monitor/monitor').Transport
      citation: (id: string) => Promise<void>
      notify: (body: string) => Promise<boolean>
      onInbox: (callback: () => void) => void
      onNotifyFailed: (callback: () => void) => void
      catalog: () => Promise<string[]>
      memory: () => Promise<number>
      check: (step: string, data?: unknown) => Promise<void>
    }
  }
}
export class Repository {
  current?: Catalog
  message = 'Загрузка каталога…'
  private worker?: ReturnType<typeof createPropagationWorker>
  suspended = false
  private samples = new Map<number, Float64Array>()
  private pending?: number
  private exact?: number
  private frame = new Float64Array(0)
  private loading = false
  constructor(private view: Observatory) {}
  private apply(c: Catalog) {
    this.current = c
    this.view.setCatalog(c.satellites)
    this.worker?.dispose()
    this.samples.clear()
    this.pending = this.exact = undefined
    this.frame = new Float64Array(c.satellites.length * 3)
    this.worker = createPropagationWorker(c.satellites, (data, t) => {
      this.pending = undefined
      this.samples.set(t, data)
    })
    this.message = { network: 'Обновлено', cache: 'Локальный кеш', bundled: 'Встроенный каталог' }[
      c.origin
    ]
  }
  async start() {
    try {
      this.apply(await loadSatellites())
    } catch {
      this.message = 'Не удалось прочитать каталог'
      return
    }
    if (window.orbit && !location.search.includes('test=1')) void this.refresh()
  }
  async refresh() {
    if (!this.current || this.loading) return this.message
    if (!window.orbit) return 'Обновление доступно в приложении для Mac'
    this.loading = true
    const old = this.message
    this.message = 'Обновление…'
    try {
      const newer = await refreshSatellites(this.current, window.orbit.catalog)
      if (newer === this.current) {
        this.message = old
        return 'Запросы к CelesTrak доступны раз в два часа'
      }
      this.apply(newer)
      return this.message
    } catch {
      return (this.message = 'Источник недоступен. Сохранён последний каталог')
    } finally {
      this.loading = false
    }
  }
  get stale() {
    return this.current && Date.now() - Date.parse(this.current.updatedAt) > GP_INTERVAL_MS * 12
  }
  tick(time: number, _now: number, rate: number) {
    this.suspended = Math.abs(rate) > 60
    if (!this.worker || !this.view.layer.satellites || this.view.cinematic || this.suspended) {
      this.exact = undefined
      this.view.count = 0
      return
    }

    // Keep an extra sample ahead of playback so crossing a grid boundary never
    // requires waiting for a worker response under normal load.
    const step = Math.max(2000, Math.round(Math.abs(rate) * 150))
    const a = rate === 0 ? time : Math.floor(time / step) * step
    const b = a + step
    const targets = rate === 0 ? [time] : rate > 0 ? [a, b, b + step] : [b, a, a - step]
    for (const t of this.samples.keys()) {
      if (!targets.includes(t) && (rate === 0 || (t !== a - step && t !== b + step)))
        this.samples.delete(t)
    }
    if (this.pending === undefined) {
      const request = targets.find((t) => !this.samples.has(t))
      if (request !== undefined) {
        this.pending = request
        this.worker.update(request)
      }
    }

    const exact = this.samples.get(time)
    if (exact) {
      if (this.exact !== time) this.view.positions(exact)
      this.exact = time
      return
    }
    this.exact = undefined
    const left = this.samples.get(a),
      right = this.samples.get(b)
    if (!left || !right || rate === 0) {
      // Do not display the previous epoch while seeking or extrapolate a stale frame.
      this.view.count = 0
      return
    }
    const u = (time - a) / step
    const correction = (u * (u - 1)) / 2
    const prev = this.samples.get(a - step),
      next = this.samples.get(b + step)
    // Quadratic interpolation via the second difference. At startup and near
    // the validity limits use a chord between valid endpoints only.
    for (let i = 0; i < this.frame.length; i++) {
      const x = left[i],
        y = right[i]
      const second =
        prev && Number.isFinite(prev[i])
          ? prev[i] - 2 * x + y
          : next && Number.isFinite(next[i])
            ? x - 2 * y + next[i]
            : 0
      this.frame[i] = x + (y - x) * u + correction * second
    }
    this.view.positions(this.frame)
  }
}
