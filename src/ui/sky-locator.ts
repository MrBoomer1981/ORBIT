import { Rotation_EQJ_GAL } from 'astronomy-engine'
import { Matrix3, Vector3, type PerspectiveCamera, type Quaternion } from 'three'
import type { DeepObject } from '../astro/deep'
import { equatorial } from '../render/deep'
import type { Observatory } from '../render/scene'
import type { Sky } from '../render/sky'

const radians = Math.PI / 180
const eqjToGalactic = new Matrix3().fromArray(Rotation_EQJ_GAL().rot.flat())
const turn = 2 * Math.PI
const orange = '#ffad63'
const fieldColor = '#66e4ce'

function galactic(ray: Vector3) {
  const { x, y, z } = ray.applyMatrix3(eqjToGalactic)
  return {
    longitude: (360 + Math.atan2(y, x) / radians) % 360,
    latitude: Math.atan2(z, Math.hypot(x, y)) / radians,
  }
}

export function galacticCoordinates(obj: Pick<DeepObject, 'ra' | 'dec'>) {
  return galactic(equatorial(obj.ra, obj.dec))
}

// Equal-area Hammer projection. Coordinates are fractions of the two ellipse
// radii, with increasing Galactic longitude to the left and north at the top.
export function hammer(longitude: number, latitude: number) {
  const l = longitude > 180 ? longitude - 360 : longitude
  const a = (l * radians) / 2
  const b = latitude * radians
  const d = Math.sqrt(1 + Math.cos(b) * Math.cos(a))
  return { x: (-Math.cos(b) * Math.sin(a)) / d, y: -Math.sin(b) / d, l }
}

// Sample the image perimeter rather than approximating the view as a circle.
// The inverse projection includes the HUD's asymmetric lens shift.
export function fieldOutline(camera: PerspectiveCamera, skyRotation: Quaternion) {
  const rotation = skyRotation.clone().invert().multiply(camera.quaternion)
  const ray = new Vector3()
  const corners = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ]
  const outline: (ReturnType<typeof hammer> & { gap: boolean })[] = []
  for (let edge = 0; edge < 4; edge++) {
    const [x, y] = corners[edge]
    const [endX, endY] = corners[edge + 1]
    for (let i = 0; i <= 16; i++) {
      if (edge && !i) continue
      ray
        .set(x + ((endX - x) * i) / 16, y + ((endY - y) * i) / 16, 0)
        .applyMatrix4(camera.projectionMatrixInverse)
        .applyQuaternion(rotation)
      const { longitude, latitude } = galactic(ray)
      const point = hammer(longitude, latitude)
      const previous = outline.at(-1)
      // Start a new stroke at the Galactic anticenter to avoid a spurious
      // line across the entire sky when the view straddles the chart seam.
      outline.push({ ...point, gap: !!previous && Math.abs(previous.l - point.l) > 180 })
    }
  }
  return outline
}

type Pen = CanvasRenderingContext2D
function dot(ctx: Pen, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, turn)
  ctx.fill()
}

function backdrop(ctx: Pen, sky: Sky, rx: number, ry: number) {
  const gradient = ctx.createLinearGradient(0, -ry, 0, ry)
  gradient.addColorStop(0, '#060e1a')
  gradient.addColorStop(0.4, '#0b1c2f')
  gradient.addColorStop(0.5, '#153450')
  gradient.addColorStop(0.6, '#0b1c2f')
  gradient.addColorStop(1, '#060e1a')
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.ellipse(0, 0, rx, ry, 0, 0, turn)
  ctx.fill()
  ctx.strokeStyle = '#527898'
  ctx.lineWidth = 0.9
  ctx.stroke()
  ctx.save()
  ctx.clip()
  ctx.strokeStyle = '#7eacd44d'
  ctx.lineWidth = 0.65
  ctx.beginPath()
  for (const l of [-120, -60, 0, 60, 120]) {
    for (let b = -90; b <= 90; b += 3) {
      const { x, y } = hammer(l, b)
      if (b === -90) ctx.moveTo(x * rx, y * ry)
      else ctx.lineTo(x * rx, y * ry)
    }
  }
  for (const b of [-60, -30, 30, 60]) {
    for (let l = -180; l <= 180; l += 5) {
      const { x, y } = hammer(l, b)
      if (l === -180) ctx.moveTo(x * rx, y * ry)
      else ctx.lineTo(x * rx, y * ry)
    }
  }
  ctx.stroke()
  // Reuse the local HYG J2000 directions. The scene owns the catalog and its
  // asynchronous load. No second download or random background is needed.
  for (const id of sky.named.keys()) {
    const star = sky.find(id)
    if (!star || 'g' in star) continue
    const { longitude, latitude } = galactic(new Vector3(...star.direction))
    const { x, y } = hammer(longitude, latitude)
    ctx.globalAlpha = Math.min(0.92, Math.max(0.28, 0.86 - star.magnitude * 0.112))
    dot(
      ctx,
      rx * x,
      ry * y,
      Math.max(0.42, 1.12 - 0.147 * star.magnitude),
      (star.bv ?? 0) > 0.9 ? '#ffdaa7' : '#dcefff',
    )
  }
  ctx.restore()
  ctx.strokeStyle = '#8edbffb5'
  ctx.beginPath()
  ctx.moveTo(-rx, 0)
  ctx.lineTo(rx, 0)
  ctx.stroke()
  ctx.rotate(Math.PI / 4)
  ctx.fillStyle = '#a4e2ff'
  ctx.fillRect(-2.5, -2.5, 5, 5)
}

const backgrounds = new WeakMap<Sky, { image: HTMLCanvasElement; count: number }>()

export function drawLocator(
  canvas: HTMLCanvasElement,
  view: Observatory,
  obj: Pick<DeepObject, 'ra' | 'dec'>,
  camera = view.flight.camera,
  centerLabel = 'Центр',
): void {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  const ctx = canvas.getContext('2d')
  if (!ctx || w < 32 || h < 32) return
  const ratio = Math.min(3, window.devicePixelRatio || 1)
  const width = Math.round(w * ratio),
    height = Math.round(h * ratio)
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const rx = Math.min(w / 2 - 8, h - 16),
    ry = rx / 2
  const { sky } = view
  const count = sky.named.size
  let base = backgrounds.get(sky)
  if (!base || base.count !== count || base.image.width !== width || base.image.height !== height) {
    const image = canvas.ownerDocument.createElement('canvas')
    image.width = width
    image.height = height
    const pen = image.getContext('2d')
    if (!pen) return
    pen.setTransform(ratio, 0, 0, ratio, width / 2, height / 2)
    backdrop(pen, sky, rx, ry)
    base = { image, count }
    backgrounds.set(sky, base)
  }
  ctx.save()
  ctx.resetTransform()
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(base.image, 0, 0)
  ctx.setTransform(ratio, 0, 0, ratio, width / 2, height / 2)
  const { longitude, latitude } = galacticCoordinates(obj)
  const target = hammer(longitude, latitude)
  const x = target.x * rx,
    y = target.y * ry
  const outline = fieldOutline(camera, sky.scene.quaternion)
  ctx.beginPath()
  for (const p of outline) {
    if (p.gap || p === outline[0]) ctx.moveTo(p.x * rx, p.y * ry)
    else ctx.lineTo(p.x * rx, p.y * ry)
  }
  if (!outline.some((p) => p.gap)) {
    ctx.fillStyle = '#66e4ce1c'
    ctx.fill()
  }
  ctx.lineWidth = 1.25
  ctx.strokeStyle = fieldColor
  ctx.stroke()

  if (Math.abs(y) > 13) {
    ctx.beginPath()
    ctx.setLineDash([2, 2])
    for (let i = 0; i <= 12; i++) {
      const p = hammer(longitude, (latitude * i) / 12)
      if (i === 0) ctx.moveTo(rx * p.x, 0)
      else ctx.lineTo(rx * p.x, ry * p.y)
    }
    ctx.strokeStyle = '#ffad63b0'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.setLineDash([])
  }
  const labelY = y > 0 ? -15 : 15
  ctx.font = '650 10px "Manrope Variable", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.strokeStyle = '#061222'
  ctx.lineWidth = 3
  ctx.strokeText(centerLabel, 0, labelY)
  ctx.fillStyle = '#b7e5ff'
  ctx.fillText(centerLabel, 0, labelY)

  ctx.beginPath()
  ctx.arc(x, y, 5.2, 0, turn)
  ctx.strokeStyle = '#080f1c'
  ctx.lineWidth = 3.8
  ctx.stroke()
  ctx.strokeStyle = orange
  ctx.lineWidth = 1.6
  ctx.stroke()
  if (Math.hypot(x, y) > 4) {
    dot(ctx, x, y, 3.2, '#080f1c')
    dot(ctx, x, y, 1.9, orange)
  }
  ctx.restore()
}
