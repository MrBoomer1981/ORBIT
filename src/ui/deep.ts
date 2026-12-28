import { Boxes, ChevronRight, Search } from 'lucide'
import { archive, compactUrl, fieldUrl, deepLabel, deepType } from '../engine/deep'
import { constellation } from '../engine/sky-context'
import { searchDeep, type DeepId, type DeepObject } from '../astro/deep'
import { redshiftSurvey } from '../astro/redshift'
import { isMap, isSky, isDeep, type Target } from '../engine/destinations'
import type { Observatory } from '../render/scene'
import { guideRadii, unitsPerMpc } from '../render/web'
import { Vector3 } from 'three'
import { starLabel } from './stars'
import { equatorial, fieldAxes, fieldCorners } from '../render/deep'
import { byId as $, esc, icon } from './layout'

export async function openDeep(view: Observatory, selected: Target, select: (id: Target) => void) {
  const catalog = view.deep
  const panel = $('content')
  await catalog.ready
  if ($('panel').dataset.for !== 'deep') return
  const tabs = ['Снимки', 'Галактики', 'Туманности', 'Скопления', 'Чёрные дыры и пульсары']
  panel.innerHTML = `
    <button id="open-web">${icon(Boxes, 25)}<div><b>3D-карта галактик</b>
    <small>2MRS · ${redshiftSurvey.count.toLocaleString('ru-RU')} галактик · красное смещение</small></div>${icon(ChevronRight)}</button>
    <div id="deep-tabs">${tabs.map((t, i) => `<button data-category="${i}">${t}</button>`).join('')}</div>
    <div class="deep-browser"><div><div class="deep-filter">${icon(Search, 16)}<input id="filter-deep" placeholder="Андромеда, M 42, NGC 5139…" aria-label="Поиск по каталогу" autocomplete="off"></div>
    <div id="deep-rows"></div></div><div id="deep-preview"></div></div>
    <div class="catalog-note">${catalog.failed ? 'Файл OpenNGC недоступен.' : catalog.imagesFailed ? 'Описание снимков недоступно.' : 'OpenNGC · 12 161 объект. Введите название или номер для поиска по всему каталогу.'}</div>`
  $('open-web').onclick = () => select('web')
  const rows = $('deep-rows'),
    input = $('filter-deep') as HTMLInputElement
  const gallery = new Set<DeepId>([...catalog.fields.keys(), ...(Object.keys(archive) as DeepId[])])
  const highlights: DeepId[] = [
    'dso-m51',
    'dso-m31',
    'dso-m42',
    'dso-m13',
    'dso-sgr',
    'dso-coma',
    'dso-m1',
    'dso-m57',
  ]
  const order = (o: DeepObject) =>
    highlights.includes(o.id) ? highlights.indexOf(o.id) : gallery.has(o.id) ? 10 : 100 + (o.mag ?? 30)
  const sorted = catalog.objects.slice().sort((a, b) => order(a) - order(b))
  let tab = 0
  let preview: DeepId | undefined
  function show(o?: DeepObject) {
    if (preview === o?.id) return
    const box = $('deep-preview')
    if (!o) {
      box.replaceChildren()
      preview = undefined
      return
    }
    preview = o.id
    const field = catalog.fields.get(o.id),
      item = archive[o.id]
    const url = field ? fieldUrl(field.file) : item ? compactUrl(item.file) : undefined
    const source = field?.credit ?? item?.credit
    box.innerHTML = `<button data-object="${o.id}" aria-label="Открыть ${esc(deepLabel(o))}">
      ${url ? `<img src="${url}" alt="">` : `<div class="sky-location">${o.ra.toFixed(4)}° · ${o.dec.toFixed(4)}°</div>`}
      <span><small>${esc(field?.survey ?? item?.caption ?? 'Положение на небе')}</small><b>${esc(deepLabel(o))} ${icon(ChevronRight)}</b></span></button>
      <div>${source ? esc(source) : 'Координаты J2000 · OpenNGC'}</div>`
  }
  function update() {
    panel
      .querySelectorAll<HTMLElement>('[data-category]')
      .forEach((b) => b.classList.toggle('chosen', Number(b.dataset.category) === tab))
    const q = input.value.trim()
    $('deep-tabs').querySelector('button')!.textContent = q ? 'Все' : 'Снимки'
    const matches = q ? searchDeep(sorted, q, sorted.length) : sorted
    const items = matches.filter((o) =>
      tab === 0
        ? !!q || gallery.has(o.id)
        : tab === 1
          ? o.kind === 'galaxy'
          : tab === 2
            ? o.kind === 'nebula'
            : tab === 3
              ? ['globular', 'open', 'group'].includes(o.kind)
              : !!archive[o.id],
    )
    let count = 0
    rows.replaceChildren()
    rows.scrollTop = 0
    function more() {
      const page = items.slice(count, count + 60)
      count += page.length
      $('deep-more')?.remove()
      rows.insertAdjacentHTML(
        'beforeend',
        page
          .map(
            (o) =>
              `<button data-object="${o.id}" class="${selected === o.id ? 'current' : ''}"><div><b>${esc(deepLabel(o))}</b><small>${esc(deepType(o))} · ${esc(constellation(o))}</small></div><span>${deepLabel(o) !== o.designation ? esc(o.designation) : esc(o.constellation)}</span></button>`,
          )
          .join(''),
      )
      if (count < items.length) {
        rows.insertAdjacentHTML(
          'beforeend',
          `<button id="deep-more">Ещё · ${count} из ${items.length}</button>`,
        )
        $('deep-more').onclick = more
      }
    }
    more()
    if (!items.length) rows.innerHTML = '<p>В этом разделе совпадений нет.</p>'
    show(items[0])
  }
  input.oninput = () => {
    tab = 0
    update()
  }
  input.onkeydown = (e) => {
    if (e.key === 'Enter') rows.querySelector('button')?.click()
  }
  function inspect(e: Event) {
    const key = (e.target as Element).closest<HTMLElement>('[data-object]')?.dataset.object
    if (key) show(catalog.lookup.get(key as DeepId))
  }
  rows.onpointerover = inspect
  rows.addEventListener('focusin', inspect)
  panel.onclick = (e) => {
    const button = (e.target as Element).closest('button')
    if (button?.dataset.object) select(button.dataset.object as DeepId)
    if (button?.dataset.category) {
      tab = Number(button.dataset.category)
      input.value = ''
      update()
    }
  }
  update()
}

export function setArchive(view: Observatory, selected: Target, open: boolean) {
  const image = $('archive').querySelector('img')!
  const item = isDeep(selected) ? archive[selected] : undefined
  $('archive').hidden = !(item && open)
  $('archive').dataset.error = ''
  const field = isDeep(selected) && view.deep.fields.has(selected)
  $('photo').hidden = !item && !field
  $('photo').textContent = field
    ? view.layer.images
      ? 'Карта неба'
      : 'Снимок'
    : open
      ? 'На небе'
      : 'Снимок'
  $('hud').classList.toggle('photograph', !!item && open)
  if (item && open) {
    image.onerror = () => {
      setArchive(view, selected, false)
      $('archive').dataset.error = '1'
    }
    image.alt = item.caption
    image.src = compactUrl(item.file)
  } else {
    image.onerror = null
    image.removeAttribute('src')
  }
}

export function imageCredit(view: Observatory, selected: Target) {
  const box = $('image-credit')
  const item = isDeep(selected) ? archive[selected] : undefined
  const field = view.deep.field
  const text =
    item && !$('archive').hidden
      ? item.caption + ' · ' + item.credit
      : field && view.deep.state === 'ready'
        ? 'Архив · ' + field.survey + ' · ' + field.credit
        : ''
  if (box.textContent !== text) box.textContent = text
  box.hidden = !text
}

export function markDeep(view: Observatory, selected: Target, labels: boolean) {
  const canvas = $('chart') as HTMLCanvasElement
  const map = isMap(selected)
  canvas.hidden =
    view.cinematic ||
    view.hidden ||
    !$('archive').hidden ||
    !(map || isSky(selected)) ||
    (!map && !view.layer.deep)
  if (canvas.hidden) return
  const scale = Math.min(devicePixelRatio, 2)
  if (
    canvas.width !== Math.round(innerWidth * scale) ||
    canvas.height !== Math.round(innerHeight * scale)
  ) {
    canvas.width = Math.round(innerWidth * scale)
    canvas.height = Math.round(innerHeight * scale)
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, innerWidth, innerHeight)
  ctx.font = '500 12px "Manrope Variable"'
  ctx.shadowColor = '#01040a'
  ctx.shadowBlur = 4
  ctx.lineWidth = 1
  const tag = (x: number, y: number, text: string) => {
    if (map) {
      ctx.fillStyle = '#030810d9'
      ctx.beginPath()
      ctx.roundRect(x + 5, y - 11, ctx.measureText(text).width + 12, 22, 6)
      ctx.fill()
    }
    ctx.fillStyle = '#cee5f4'
    ctx.fillText(text, x + 11, y + 4)
  }
  const ring = (x: number, y: number, size: number, color: string) => {
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.arc(x, y, size, 0, 2 * Math.PI)
    ctx.stroke()
  }
  const camera = view.flight.camera
  if (map) {
    const center = view.web.project(view.web.at(selected)!, camera)
    if (center) {
      ring(center.x, center.y, selected === 'web' ? 5 : 15, '#ffdea6')
      if (selected === 'web' && labels) tag(center.x, center.y, 'Млечный Путь')
    }
    if (view.layer.guides && labels)
      for (const radius of guideRadii) {
        const p = view.web.project(new Vector3(0, 0, unitsPerMpc * radius), camera)
        if (
          p &&
          p.x > 0.26 * innerWidth &&
          p.x < innerWidth - 150 &&
          p.y > 110 &&
          p.y < innerHeight - 180
        )
          tag(p.x, p.y, radius + ' Мпк')
      }
    return
  }
  const used: { x: number; y: number }[] = []
  const context = view.deep.context
  const obj = isDeep(selected) ? view.deep.lookup.get(selected) : undefined
  if (obj && (context || (view.deep.field && camera.fov > view.deep.fov(obj) * 1.6))) {
    const center = view.sky.projectDirection(equatorial(obj.ra, obj.dec))
    const field = view.deep.field
    let lowerEdge = 0
    if (field && view.deep.state === 'ready') {
      const corners = fieldCorners(field).map((v) => view.sky.projectDirection(v))
      if (corners.every((p) => p !== undefined)) {
        lowerEdge = Math.max(...corners.map((p) => p!.y))
        ctx.strokeStyle = '#ffcb85'
        ctx.setLineDash([5, 3])
        ctx.beginPath()
        for (const p of corners) ctx.lineTo(p!.x, p!.y)
        ctx.closePath()
        ctx.stroke()
        ctx.setLineDash([])
      }
    }
    if (center) {
      const { x, y } = center
      ring(x, y, 13, '#ffb363')
      if (labels || context) {
        ctx.fillStyle = '#ffcf99'
        ctx.font = '650 13px "Manrope Variable"'
        const text = deepLabel(obj)
        const width = ctx.measureText(text).width
        const tx = Math.max(innerWidth * 0.255, Math.min(innerWidth - width - 90, x - width / 2))
        const ty = Math.max(y + 34, Math.min(lowerEdge + 19, innerHeight - 202))
        ctx.fillText(text, tx, ty)
        used.push({ x, y }, { x, y: ty - 4 })
        ctx.font = '500 12px "Manrope Variable"'
      }
    }
    if (context && view.layer.stars && labels) {
      // Draw the brightest named references first. Their proximity is angular.
      const stars = []
      for (const id of view.sky.named.keys()) {
        const star = view.sky.find(id)
        if (!star || 'g' in star || star.magnitude > 4) continue
        const p = view.sky.project(star)
        if (
          p &&
          p.x > innerWidth * 0.272 &&
          p.x < innerWidth - 190 &&
          p.y > 148 &&
          p.y < innerHeight - 202
        )
          stars.push({ ...p, id, mag: star.magnitude })
      }
      stars.sort((a, b) => a.mag - b.mag)
      for (const { x, y, id } of stars) {
        if (used.length >= 9) break
        if (used.some((p) => Math.abs(p.y - y) < 25 && Math.abs(p.x - x) < 135)) continue
        tag(x, y, starLabel(view.sky, id))
        used.push({ x, y })
      }
    }
  }
  for (const { o, x, y } of view.deep.spots) {
    if (context && o.id === selected) continue
    const target = o.id === selected
    const color = target ? '#afe9ff' : o.kind === 'galaxy' ? '#ffcd9399' : '#8de6edaa'
    const size = o.major
      ? (innerHeight * Math.tan((o.major * Math.PI) / 21600)) /
        (2 * Math.tan((camera.fov * Math.PI) / 360))
      : 0
    if (target && size > 12) {
      const { right, up } = fieldAxes(o)
      const pa = ((o.angle ?? 0) * Math.PI) / 180
      const axis = equatorial(o.ra, o.dec)
        .addScaledVector(up, 0.00001 * Math.cos(pa))
        .addScaledVector(right, -0.00001 * Math.sin(pa))
      const q = view.sky.projectDirection(axis.normalize())
      const angle = q ? Math.atan2(q.y - y, q.x - x) : 0
      const ratio = o.angle != null && o.minor && o.major ? o.minor / o.major : 1
      ctx.strokeStyle = '#8cd8ffaf'
      ctx.setLineDash([6, 6])
      ctx.beginPath()
      ctx.ellipse(x, y, size, size * ratio, angle, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
    }
    ring(x, y, target ? 11 : 4, color)
    if (
      !labels ||
      target ||
      used.length >= 8 ||
      x < innerWidth * 0.26 ||
      x > innerWidth - 183 ||
      y < 108 ||
      y > innerHeight - 185
    )
      continue
    if (used.some((p) => Math.abs(p.y - y) < 24 && Math.abs(p.x - x) < 126)) continue
    tag(x, y, o.designation)
    used.push({ x, y })
  }
}
