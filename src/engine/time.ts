const lower = Date.UTC(1800, 0, 1),
  upper = Date.UTC(2201, 0, 1) - 1
export class SimulationClock {
  private instant = Date.now()
  private anchor = performance.now()
  rate = 1
  playing = true
  live = true
  read() {
    if (this.live) return Date.now()
    const time = this.instant + (this.playing ? (performance.now() - this.anchor) * this.rate : 0)
    return Math.max(lower, Math.min(time, upper))
  }
  seek(time: number, play = false) {
    if (!Number.isFinite(time)) return
    this.live = false
    this.instant = Math.min(upper, Math.max(lower, time))
    this.anchor = performance.now()
    this.playing = play
  }
  toggle() {
    this.seek(this.read(), !this.playing)
  }
  speed(value: number) {
    this.seek(this.read(), true)
    this.rate = value
  }
  reset() {
    this.live = this.playing = true
    this.rate = 1
  }
}
