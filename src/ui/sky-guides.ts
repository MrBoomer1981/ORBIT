import { title, type Language } from '../astro/atlas-catalog'
import { russian } from '../astro/star-names'
import type { StarId } from '../engine/destinations'
import type { EarthSky } from '../render/earth-sky'
import type { Observatory } from '../render/scene'

type Point = { x: number; y: number }
type Box = { left: number; right: number; top: number; bottom: number }

// Visual guides through named HYG stars. These sketches do not trace IAU boundaries.
const paths = [
  [27919, 25273, 25865, 24378, 27298, 26662, 27919], // Orion
  [25865, 26246, 26662],
  [676, 5436, 9618], // Andromeda
  [5436, 6397, 7593],
]
const guideNames: Partial<Record<StarId, string>> = {
  'hyg-676': 'Альферац',
  'hyg-5436': 'Мирах',
  'hyg-9618': 'Аламак',
  'hyg-6397': 'Адхил',
  'hyg-7593': 'Нембус',
  'hyg-9861': 'Хамаль',
  'hyg-3172': 'Шедар',
  'hyg-3814': 'Ахирд',
  'hyg-8777': 'Моталлах',
  'hyg-744': 'Каф',
  'hyg-113521': 'Шеат',
  'hyg-113603': 'Маркаб',
  'hyg-25920': 'Арнеб',
  'hyg-26176': 'Хатиса',
  'hyg-30251': 'Мирцам',
  'hyg-31601': 'Альхена',
  'hyg-13176': 'Бхарани',
  'hyg-20155': 'Прима Гиадум',
  'hyg-20837': 'Айн',
  'hyg-22961': 'Хассалех',
  'hyg-25364': 'Эльнат',
  'hyg-54712': 'Зосма',
  'hyg-54718': 'Чертан',
  'hyg-57459': 'Денебола',
  'hyg-61748': 'Поррима',
  'hyg-62890': 'Минелаува',
  'hyg-63405': 'Виндемиатрикс',
  'hyg-66040': 'Хезе',
  'hyg-67711': 'Муфрид',
}

function stroke(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = '#000c'
  ctx.lineWidth = 3.5
  ctx.stroke()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1.25
  ctx.stroke()
}

export class SkyGuides {
  private ctx: CanvasRenderingContext2D
  private lastFrame = ''
  constructor(
    canvas: HTMLCanvasElement,
    private view: Observatory,
  ) {
    this.ctx = canvas.getContext('2d')!
  }

  private sketch(fov: number) {
    if (fov <= 10) return
    const ctx = this.ctx
    ctx.beginPath()
    for (const path of paths) {
      let previous: Point | undefined
      for (const id of path) {
        const star = this.view.sky.find(`hyg-${id}`)
        const point = star && this.view.sky.project(star)
        if (previous && point) {
          ctx.moveTo(previous.x, previous.y)
          ctx.lineTo(point.x, point.y)
        }
        previous = point
      }
    }
    ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.38, (fov - 10) * 0.035)})`
    ctx.lineWidth = 1
    ctx.stroke()
  }

  draw(sky: EarthSky, lang: Language, labels: boolean, leftEdge: number) {
    const ctx = this.ctx
    const canvas = ctx.canvas
    const ratio = Math.min(2, devicePixelRatio)
    const width = Math.round(innerWidth * ratio)
    const height = Math.round(innerHeight * ratio)
    // Keep an idle Retina canvas intact until the projection or labels change.
    const key = [
      width,
      height,
      ratio,
      lang,
      labels,
      leftEdge,
      sky.mode,
      sky.object?.id,
      sky.fov,
      sky.offsetX,
      ...sky.camera.quaternion.toArray(),
      sky.stars.length,
      sky.stars[0]?.x.toFixed(1),
      sky.stars[0]?.y.toFixed(1),
      document.fonts.status,
    ].join('|')
    if (this.lastFrame === key) return
    this.lastFrame = key
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    if (sky.mode !== 'context' || !sky.object) return
    if (labels) this.sketch(sky.fov)

    const occupied: Box[] = []
    const { outline, spot } = sky
    if (outline.length === 4) {
      // Reuse the projected TAN corners, including the field rotation and
      // any offset between the photo center and the catalog coordinates.
      ctx.beginPath()
      for (const p of outline) ctx.lineTo(p.x, p.y)
      ctx.closePath()
      ctx.setLineDash([4, 3])
      stroke(ctx)
      ctx.setLineDash([])
      const xs = outline.map((p) => p.x)
      const ys = outline.map((p) => p.y)
      occupied.push({
        left: Math.min(...xs) - 5,
        right: Math.max(...xs) + 5,
        top: Math.min(...ys) - 5,
        bottom: Math.max(...ys) + 5,
      })
    }

    ctx.font = '600 12px "Manrope Variable", sans-serif'
    ctx.textBaseline = 'middle'
    const caption = (p: Point, name: string, primary = false) => {
      const w = Math.ceil(ctx.measureText(name).width) + 12
      const y = Math.round(p.y)
      if (y < 110 || y > innerHeight - 110) return false
      const sign = !primary && p.x < (spot?.x ?? innerWidth / 2) ? -1 : 1
      const field = occupied[0]
      for (const side of [sign, -sign]) {
        let x = p.x + side * (primary ? 18 : 10)
        // Keep the designation beside the small field in constellation view.
        if (primary && field && field.right - field.left < 220)
          x = side > 0 ? Math.max(x, field.right) : Math.min(x, field.left)
        const left = Math.round(x) - (side > 0 ? 0 : w)
        const right = left + w
        if (left < leftEdge + 10 || right > innerWidth - 20) continue
        if (right > innerWidth - 100 && Math.abs(y - innerHeight / 2) < 60) continue
        if (
          !primary &&
          occupied.some((b) => left < b.right && right > b.left && y - 10 < b.bottom && y + 10 > b.top)
        )
          continue
        ctx.fillStyle = '#000c'
        ctx.beginPath()
        ctx.roundRect(left, y - 10, w, 20, 6)
        ctx.fill()
        ctx.fillStyle = primary ? '#fff' : '#dadada'
        ctx.fillText(name, left + 6, y)
        occupied.push({ left: left - 5, right: right + 5, top: y - 14, bottom: y + 14 })
        return true
      }
      return false
    }
    if (spot) {
      const { x, y } = spot
      ctx.beginPath()
      ctx.arc(x, y, 12, 0, Math.PI * 2)
      stroke(ctx)
      caption(spot, 'distance' in sky.object ? title(sky.object.id, lang) : sky.object.designation, true)
      occupied.push({ left: x - 18, right: x + 18, top: y - 18, bottom: y + 18 })
    }
    if (!labels) return
    const stars = sky.stars
    for (const { x, y } of stars) occupied.push({ left: x - 8, right: x + 8, top: y - 8, bottom: y + 8 })
    let remaining = innerWidth <= 1120 ? 5 : 8
    for (const star of stars) {
      if (star.id === sky.object.id) continue
      const name = lang === 'ru' ? (russian[star.id] ?? guideNames[star.id] ?? star.name) : star.name
      if (caption(star, name) && --remaining === 0) break
    }
  }
}
