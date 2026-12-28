import { Pause, Play } from 'lucide'
import { SimulationClock } from '../engine/time'
import { byId as $, icon } from './layout'

const minute = 60000
export const stamp = (s: string) => new Date(s).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
export class Timeline extends SimulationClock {
  private step = minute
  private cache = -1
  private tickPixel = 10
  constructor() {
    super()
    $('now').onclick = () => this.reset()
    $('back').onclick = () => this.seek(this.read() - 10 * this.step)
    $('next').onclick = () => this.seek(this.read() + 10 * this.step)
    $('play').onclick = () => this.toggle()
    let x = 0,
      anchor = 0,
      dragged = false
    const t = $('timeline')
    t.onpointerdown = (e) => {
      t.setPointerCapture(e.pointerId)
      x = e.clientX
      dragged = false
      anchor = this.read()
    }
    t.onpointerup = (e) => {
      if (!t.hasPointerCapture(e.pointerId) || dragged) return
      const r = t.getBoundingClientRect()
      this.seek(anchor + ((x - r.x - r.width * 0.5) * this.step) / this.tickPixel)
    }
    t.onpointermove = (e) => {
      if (!t.hasPointerCapture(e.pointerId) || Math.abs(x - e.clientX) < 2) return
      dragged = true
      this.seek(anchor + ((x - e.clientX) * this.step) / this.tickPixel)
    }
    t.onwheel = (e) => {
      this.seek(this.read() + ((e.deltaX || e.deltaY) * this.step) / this.tickPixel)
    }
    t.onkeydown = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        this.seek(this.read() + (e.key === 'ArrowLeft' ? -1 : 1) * this.step)
    }
    addEventListener('resize', () => (this.cache = -1))
  }
  update(d: Date) {
    const t = d.toISOString()
    $('now').classList.toggle('live', this.live)
    $('utc').textContent = t.slice(11, 19)
    $('date').textContent = d
      .toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
      .replace(' г.', '')
    const play = $('play')
    if (play.dataset.playing !== String(this.playing)) {
      play.dataset.playing = String(this.playing)
      play.innerHTML = icon(this.playing ? Pause : Play, 17)
      play.setAttribute(
        'aria-label',
        (play.title = (this.playing ? 'Пауза' : 'Продолжить') + ' · Пробел'),
      )
    }
    const rate = Math.abs(this.rate)
    const unit = rate >= 86400 ? 86400000 : rate >= 3600 ? 3600000 : minute
    if (unit !== this.step) {
      this.step = unit
      this.cache = -1
    }
    $('speed').firstElementChild!.textContent =
      rate >= 86400 ? this.rate / 86400 + ' д/с' : this.rate + '×'
    const span = unit === minute ? '10 минут' : unit === 3600000 ? '10 часов' : '10 дней'
    for (const [key, direction] of [
      ['back', 'назад'],
      ['next', 'вперёд'],
    ]) {
      const btn = $(key)
      btn.title = 'На ' + span + ' ' + direction
      btn.setAttribute('aria-label', btn.title)
    }
    const minutes = +d / this.step
    const base = Math.floor(minutes / 10) * 10
    if (this.cache !== base) {
      this.cache = base
      const width = $('timeline').clientWidth
      this.tickPixel = Math.max(7.5, Math.min(14, width / 68))
      const half = Math.ceil(width / this.tickPixel / 2) + 11
      let ticks = ''
      for (let m = -half; m < half; m++) {
        const left = 'left:' + m * this.tickPixel + 'px'
        ticks +=
          '<i class="' +
          (m % 10 === 0 ? 'major' : m % 5 === 0 ? 'half' : '') +
          '" style="' +
          left +
          '"></i>'
        if (m % 10 === 0)
          ticks +=
            '<small style="' +
            left +
            '">' +
            (this.step === minute
              ? new Date((base + m) * this.step).toISOString().slice(11, 16)
              : new Date((base + m) * this.step)
                  .toISOString()
                  .slice(5, this.step === 3600000 ? 13 : 10)
                  .replace('T', ' ')) +
            '</small>'
      }
      $('ticks').innerHTML = ticks
    }
    $('ticks').style.transform = 'translateX(' + (base - minutes) * this.tickPixel + 'px)'
    $('timeline').setAttribute('aria-valuetext', t)
  }
}
