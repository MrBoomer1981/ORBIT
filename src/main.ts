import './ui/theme.css'
import { switchAtlas } from './start'
import { Navigation } from './ui/navigation'
import './ui/deep.css'
import './ui/events.css'
import { EventPanel } from './ui/events'
import { openDeep, markDeep, imageCredit, setArchive } from './ui/deep'
import { searchDeep } from './astro/deep'
import { deepType } from './engine/deep'
import { unitsPerMpc } from './render/web'
import { openAtlas, emblem } from './ui/atlas'
import { alcyone, defaultField, findStars, markStars, proxima, barnard } from './ui/stars'
import {
  isPlanet,
  isStar,
  isDeep,
  isSky,
  isMap,
  type StarId,
  isVisitor,
  isOverview,
  parentView,
  planetIds,
  visitorIds,
  overviews,
  classification,
} from './engine/destinations'
import { visitors } from './astro/visitors'
import { planets } from './astro/planets'
import { Clock3, Star, Telescope, RotateCcw, RefreshCw, Crosshair } from 'lucide'
import { Observatory } from './render/scene'
import { EARTH } from './render/coordinates'
import type { Target } from './render/camera'
import { Repository } from './engine/catalog'
import { byId as $, layout, icon, esc, art } from './ui/layout'
import { stamp, Timeline } from './ui/time'
import { toId, facts, label, nice, rows, option } from './ui/readouts'

layout()
document.body.classList.toggle('native', !!window.orbit)
const clock = new Timeline()
const view = new Observatory($('viewport'))
const repo = new Repository(view)
const qa = new URLSearchParams(location.search).get('test') === '1' && !!window.orbit
let mode = 'science'
let selected: Target = 'saturn'
const saved = new Set<Target>(JSON.parse(localStorage.getItem('saved') ?? '[]'))
const canvas = view.renderer.domElement
const panel = $('panel'),
  content = $('content')
let toastTimer = 0
function toast(text: string) {
  $('message').textContent = text
  $('message').hidden = false
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => ($('message').hidden = true), 3200)
}
const date = () => new Date(clock.read())
const showFavorite = () => {
  $('favorite').classList.toggle('active', saved.has(selected))
  $('favorite').title = saved.has(selected) ? 'Убрать из избранного' : 'В избранное'
  $('favorite').setAttribute('aria-label', $('favorite').title)
}
function close() {
  $(panel.dataset.for ?? 'close')?.classList.remove('active')
  panel.hidden = true
  content.onclick = null
  content.innerHTML = ''
  delete panel.dataset.for
}
function show(id: string, title: string, html: string) {
  if (panel.dataset.for === id) {
    close()
    return false
  }
  close()
  panel.hidden = false
  panel.dataset.for = id
  panel.scrollTop = 0
  $(id)?.classList.add('active')
  $('panel-title').textContent = title
  content.innerHTML = html
  return true
}
let navigation = 0
const nav = new Navigation(view, { date, close, toast, selected: () => selected, select: selectCard })
function inspect(id: Target) {
  if (isSky(id) || isMap(id)) return choose(id)
  nav.inspect(id)
}
let previousBody: Target = 'saturn'
let lastStar: StarId = alcyone
async function choose(id: Target, move = true, keepZoom = false) {
  const request = ++navigation
  if (isDeep(id)) {
    if (!view.deep.objects.length) await view.deep.ready
    if (navigation !== request) return
    const o = view.deep.lookup.get(id)
    if (!o) {
      toast('Объект отсутствует в локальном каталоге')
      return
    }
    nav.enterChart(id)
    view.observeDeep(o, date(), keepZoom && isSky(selected))
  } else if (isMap(id)) {
    const loaded = await view.web.load()
    if (navigation !== request) return
    if (!loaded || !view.web.at(id)) {
      toast('Данные 2MRS недоступны')
      return
    }
    nav.enterChart(id)
  } else if (isStar(id)) {
    const star = view.sky.find(id) ?? (await view.sky.resolve(id))
    if (navigation !== request) return
    if (!star) {
      toast(view.sky.stream.failed ? 'Файлы каталога недоступны' : 'Звезды нет в локальной выборке')
      return
    }
    lastStar = id
    nav.enterChart(id)
    view.observe(star, date(), keepZoom ? undefined : defaultField(id))
  }
  if (typeof id === 'number' && !view.satellites.has(id)) {
    toast('Объект пока недоступен')
    return
  }
  close()
  if (!isSky(id) && !isMap(id)) {
    nav.leave()
    if (nav.inChart) nav.leaveChart()
    nav.unlock()
  }
  if (isOverview(id)) {
    if (view.cinematic) setMode('science')
    view.layer.orbits = true
  }
  const changed = id !== selected
  if (isMap(id) !== isMap(selected) && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    canvas.animate([{ opacity: 0.06 }, { opacity: 1 }], { duration: 480, easing: 'ease-out' })
  if ((isSky(id) || isMap(id)) && !isSky(selected) && !isMap(selected)) previousBody = selected
  if (!isSky(id) && move && (changed || view.flight.focus !== id || id === 'earth')) {
    if (!view.focus(id, date())) {
      view.focus(isVisitor(id) ? 'system' : 'earth', date())
      toast(isVisitor(id) ? 'Нет эфемерид на выбранную дату' : 'Для этой даты нет положения спутника')
    }
  }
  selectCard(id, keepZoom)
}
function selectCard(id: Target, keepZoom = false) {
  ++navigation
  selected = id
  $('approach').hidden = id !== 25544
  showFavorite()
  nav.refresh()
  setArchive(view, id, view.layer.images && !keepZoom)
  $('hud').classList.toggle('deep-view', isDeep(id) || isMap(id))
  $('recenter').hidden = !isSky(id)
  $('sky').classList.toggle('active', isStar(id))
  $('sky').setAttribute('aria-pressed', String(isStar(id)))
  $('sky').title = isStar(id)
    ? 'Вернуться · ' + label(view, previousBody) + ' · G'
    : 'Звёздный атлас · G'
  facts(view, id, date())
}
const events = new EventPanel(
  clock,
  () => show('events', 'События', ''),
  (e) => {
    close()
    clock.seek(e.at)
    if (e.target) {
      if (mode !== 'science') setMode('science')
      const reframe = selected === e.target && e.target !== 'earth' && view.flight.focus === e.target
      void choose(e.target)
      if (reframe) view.focus(e.target, date())
      if (e.kind === 'eclipse' || e.kind === 'phase')
        view.flight.frameEclipseOrPhase(view.moon, view.sun)
    }
    if (e.source === 'noaa') toast('Солнце в момент пика · Поверхность иллюстративная')
    if (e.source === 'gcn') toast('Время публикации циркуляра · Камера не меняется')
  },
  toast,
  qa,
)
function setMode(m: string) {
  close()
  if (nav.inMap) nav.leave()
  nav.sky.clear()
  mode = m
  view.cinematic = m === 'cinema'
  view.layer.satellites = m === 'monitor'
  $('hud').classList.toggle('cinema', view.cinematic)
  document
    .querySelectorAll<HTMLElement>('[data-mode]')
    .forEach((b) => b.classList.toggle('active', b.dataset.mode === mode))
  $('event-summary').hidden = mode !== 'monitor'
  if (mode === 'monitor') toast('Спутники · SGP4 по данным CelesTrak · L — фильтры · E — события')
}
$('modes').onclick = (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-mode]')?.dataset.mode
  if (id) setMode(id)
}
$('favorite').onclick = () => {
  if (saved.has(selected)) saved.delete(selected)
  else saved.add(selected)
  localStorage.setItem('saved', JSON.stringify([...saved]))
  showFavorite()
}
$('approach').onclick = () => {
  if (!view.at(25544, date())) {
    toast('Для этой даты нет положения станции')
    return
  }
  if (view.flight.focus !== 25544) view.focus(25544, date())
  if (view.station.state === 'failed') {
    toast('Не удалось загрузить модель станции')
    return
  }
  view.flight.approach(!view.flight.close)
}
$('close').onclick = close
$('deep').onclick = () => {
  if (show('deep', 'Глубокий космос', '<p>Загрузка каталога…</p>')) void openDeep(view, selected, choose)
}
$('photo').onclick = () => {
  if (isDeep(selected) && view.deep.fields.has(selected)) {
    view.layer.images = !view.layer.images
    if (!view.layer.images) view.layer.deep = true
    close()
  }
  setArchive(view, selected, !!$('archive').hidden)
}
$('sky').onclick = () => (isStar(selected) ? nav.back() : choose(lastStar))
$('recenter').onclick = () => choose(selected, true, true)
$('atlas').onclick = () => {
  if (show('atlas', 'Солнечная система', '')) openAtlas(view, selected, inspect)
}
$('jump').onclick = (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id
  if (id) inspect(toId(id))
}
$('details').onclick = () => {
  if (show('details', label(view, selected), '<div id="readout"></div>')) facts(view, selected, date())
}
$('facts').onclick = (e) => {
  const map = (e.target as Element).closest<HTMLElement>('[data-map]')?.dataset.map
  if (map) {
    inspect(toId(map))
    return
  }
  if ((e.target as Element).closest('#coverage') && isVisitor(selected)) {
    const info = visitors[selected]
    const ms = Math.max(Date.parse(info.start), Math.min(Date.now(), Date.parse(info.end)))
    clock.seek(ms)
    choose(selected)
    return
  }
  if ((e.target as Element).closest('#epoch') && repo.current) {
    clock.seek(Date.parse(repo.current.updatedAt))
    choose(selected, false)
    view.focus(selected, date())
  }
}
function search() {
  if (
    !show(
      'search',
      'Поиск объектов',
      '<input id="query" placeholder="Название, M, NGC, 2MRS, Gaia или NORAD" autocomplete="off"/><div id="results"></div>',
    )
  )
    return
  const input = $('query') as HTMLInputElement
  const result = $('results')
  const item = (id: Target) => {
    const sat = typeof id === 'number' ? view.satellites.get(id) : undefined
    const o = isDeep(id) ? view.deep.lookup.get(id) : undefined
    const hint = o
      ? o.designation === label(view, id)
        ? deepType(o)
        : o.designation
      : sat
        ? 'NORAD ' + id
        : classification(id)
    return `<button data-id="${id}">${icon(emblem(id), 17)}${esc(label(view, id))}<span>${esc(hint)}</span></button>`
  }
  let searchNumber = 0
  let enterWhenReady = false
  async function update() {
    const version = ++searchNumber
    enterWhenReady = false
    const q = input.value.toLowerCase().trim()
    const base: Target[] = ['earth', 'moon', 'sun', 25544, 20580, 48274, alcyone, proxima, barnard]
    const gaia = /^(?:gaia[ -]*(?:dr3[ -]*)?|dr3[ -]*)(\d{1,19})$/.exec(q) ?? /^(\d{9,19})$/.exec(q)
    if (gaia) {
      const id: StarId = `gaia-${gaia[1]}`
      result.innerHTML = '<p>Поиск в Gaia DR3…</p>'
      const star = await view.sky.resolve(id)
      if (version !== searchNumber || !result.isConnected) return
      result.innerHTML = star
        ? item(id)
        : view.sky.stream.failed
          ? '<p>Не удалось прочитать каталог Gaia DR3.</p>'
          : '<p>В локальной выборке Gaia DR3 этого номера нет.</p>'
      if (enterWhenReady) result.querySelector('button')?.click()
      return
    }
    const webQuery = /^(?:2mrs|2mass|2masx)\s*j?([\d+-]*)$/.exec(q) ?? /^(\d{8}[+-]\d{1,7})$/.exec(q)
    if (webQuery) {
      result.innerHTML = '<p>Поиск в 2MRS…</p>'
      const ok = await view.web.load()
      if (version !== searchNumber || !result.isConnected) return
      const prefix = webQuery[1]
      result.innerHTML = !ok
        ? '<p>Каталог 2MRS недоступен.</p>'
        : !prefix
          ? item('web')
          : view.web.rows
              .filter((g) => g.id.startsWith(prefix))
              .slice(0, 40)
              .map((g) => item(`web-${g.id}`))
              .join('') || '<p>В выборке 2MRS такого номера нет.</p>'
      if (enterWhenReady) result.querySelector('button')?.click()
      return
    }
    if (!q) {
      result.innerHTML =
        (saved.size ? '<div class="micro">Избранное</div>' + [...saved].map(item).join('') : '') +
        '<div class="micro">Быстрый переход</div>' +
        [...base, 'dso-m31' as const, 'dso-m42' as const, 'web' as const]
          .filter((id) => typeof id === 'string' || view.satellites.has(id))
          .map(item)
          .join('') +
        '<p>' +
        nice(view.satellites.size) +
        ' объектов CelesTrak · ' +
        repo.message +
        '</p><p>Gaia DR3 · ' +
        nice(view.sky.stream.manifest?.count ?? 0) +
        ' источников. Поиск по полному номеру или имени звезды.</p>'
      return
    }
    const aliases: Record<string, string> = {
      earth: 'earth',
      sun: 'sun',
      moon: 'moon',
      25544: 'iss мкс международная космическая станция',
      20580: 'hubble',
      48274: 'tiangong',
    }
    base.push(...planetIds, ...visitorIds, ...Object.keys(overviews).map(toId))
    for (const id of visitorIds) aliases[id] = visitors[id].aliases
    for (const id of planetIds) aliases[id] = id + ' ' + planets[id].naif
    const matches = new Set<Target>()
    if (view.satellites.has(Number(q))) matches.add(Number(q))
    for (const id of base)
      if ((label(view, id) + ' ' + (aliases[id] ?? id)).toLowerCase().includes(q)) matches.add(id)
    if (!view.deep.objects.length) {
      result.innerHTML = '<p>Поиск…</p>'
      await view.deep.ready
      if (version !== searchNumber || !result.isConnected) return
    }
    if (['карта галактик', '3d-карта', '2mrs', 'галактики'].some((s) => s.includes(q)))
      matches.add('web')
    if (!/^\d+$/.test(q)) for (const o of searchDeep(view.deep.objects, q)) matches.add(o.id)
    for (const id of findStars(view.sky, q)) matches.add(id)
    for (const sat of view.satelliteList) {
      if (matches.size >= 60) break
      if (sat.name.toLowerCase().includes(q) || String(sat.id).startsWith(q)) matches.add(sat.id)
    }
    result.innerHTML =
      [...matches].map(item).join('') ||
      '<p>Совпадений нет. Проверьте название или номер в каталоге.</p>'
    if (enterWhenReady) result.querySelector('button')?.click()
  }
  input.oninput = update
  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      enterWhenReady = true
      result.querySelector('button')?.click()
    }
  }
  result.onclick = (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id
    if (id) inspect(toId(id))
  }
  update()
  input.focus()
}
$('search').onclick = search
$('speed').onclick = () => {
  if (
    show(
      'speed',
      'Скорость времени',
      [-86400, -3600, -60, -10, -1, 0.1, 0.5, 1, 5, 10, 60, 600, 3600, 86400, 604800]
        .map(
          (rate) =>
            '<button class="pill ' +
            (rate === clock.rate ? 'active' : '') +
            '" data-rate="' +
            rate +
            '">' +
            (Math.abs(rate) >= 86400 ? rate / 86400 + ' д/с' : rate + '×') +
            '</button>',
        )
        .join(''),
    )
  ) {
    content.querySelectorAll<HTMLElement>('[data-rate]').forEach(
      (b) =>
        (b.onclick = () => {
          clock.speed(Number(b.dataset.rate))
          close()
        }),
    )
  }
}
$('time').onclick = () => {
  if (
    !show(
      'time',
      'Дата и время UTC',
      '<input id="chosen" type="datetime-local" step="1" min="1800-01-01T00:00" max="2200-12-31T23:59:59" value="' +
        date().toISOString().slice(0, 19) +
        '">' +
        option('go', 'Перейти и остановить время', icon(Clock3)) +
        option('epoch-jump', 'К дате каталога', icon(art.sat)) +
        '<p>У околоземных спутников доступны расчёты в пределах 14 суток от эпохи их элементов. Для малых тел и дальних аппаратов загружены таблицы 2024–2034 гг. Будущие положения являются прогнозом.</p>',
    )
  )
    return
  $('go').onclick = () => {
    const input = $('chosen') as HTMLInputElement
    if (!input.reportValidity() || !input.value) return
    clock.seek(Date.parse(input.value + 'Z'))
    close()
  }
  $('epoch-jump').onclick = () => {
    if (repo.current) clock.seek(Date.parse(repo.current.updatedAt))
    close()
  }
}
const toggle = (key: string, name: string, on: boolean) =>
  `<label class="row">${name}<input data-key="${key}" type="checkbox" ${on ? 'checked' : ''}></label>`
function catalogInfo() {
  const time = repo.current ? stamp(repo.current.updatedAt) : ''
  return (
    '<div class="micro">CelesTrak · ' +
    nice(view.satelliteList.length) +
    '</div><p>' +
    repo.message +
    '<br>' +
    time +
    (repo.stale ? ' · устарел' : '') +
    '</p>' +
    option('refresh', 'Проверить обновления', icon(RefreshCw, 16))
  )
}
function refreshButton() {
  $('refresh').onclick = async () => {
    close()
    toast(await repo.refresh())
  }
}
$('layers').onclick = () => {
  const keys = {
    clouds: 'Облака · архив',
    city: 'Ночные огни',
    atmosphere: 'Атмосфера',
    stars: 'Яркие звёзды · HYG',
    gaia: 'Звёзды · Gaia DR3',
    deep: 'Метки глубокого космоса',
    images: nav.sky.active ? 'Снимки в обзоре' : 'Архивные снимки',
    guides: 'Шкала 3D-карты',
    tracks: 'Орбита спутника',
    orbits: 'Траектории Солнечной системы',
    rings: 'Кольца Сатурна',
    labels: 'Подписи объектов',
    satellites: 'Весь каталог спутников',
  }
  const categories = [...new Set(view.satelliteList.map((s) => s.category))].sort()
  if (
    !show(
      'layers',
      'Слои',
      Object.entries(keys)
        .map(([k, v]) => toggle(k, v, view.layer[k as keyof typeof keys]))
        .join('') +
        '<label class="row">Предел величины G<select id="limit-g">' +
        [0, 8, 9, 10, 12, 16, 21]
          .map(
            (n) =>
              `<option value="${n}" ${n === view.sky.manualLimit ? 'selected' : ''}>${n || 'Авто'}</option>`,
          )
          .join('') +
        '</select></label>' +
        '<p>В режиме «Авто» при приближении видны более тусклые звёзды. Весь небосвод до G &lt; 10, глубже — окрестности Солнца и поле Плеяд.</p>' +
        '<div class="micro">Фильтры спутников</div><p>Голубые точки обозначают аппараты, оранжевые — обломки. Группы определены по названию.</p>' +
        ['Все', ...categories]
          .map(
            (c) =>
              `<button data-group="${c}" class="pill ${(c === 'Все' ? !view.filters.size : view.filters.has(c)) ? 'active' : ''}">${c}</button>`,
          )
          .join('') +
        catalogInfo(),
    )
  )
    return
  content.querySelectorAll<HTMLInputElement>('input').forEach(
    (c) =>
      (c.onchange = () => {
        view.layer[c.dataset.key as keyof typeof keys] = c.checked
        if (nav.sky.active) nav.sky.caption()
        else if (c.dataset.key === 'images') setArchive(view, selected, c.checked)
      }),
  )
  $('limit-g').onchange = (e) => (view.sky.manualLimit = Number((e.target as HTMLSelectElement).value))
  content.querySelectorAll<HTMLElement>('[data-group]').forEach(
    (b) =>
      (b.onclick = () => {
        const cat = b.dataset.group!
        if (cat === 'Все') view.filters.clear()
        else if (view.filters.has(cat)) view.filters.delete(cat)
        else view.filters.add(cat)
        view.layer.satellites = true
        view.refilter()
        close()
        $('layers').click()
      }),
  )
  refreshButton()
}
$('camera').onclick = () => {
  const current = view.flight
  const views: (import('./render/camera').FlightPose & {
    archive?: boolean
    images?: boolean
    target?: Target
  })[] = JSON.parse(localStorage.getItem('views') ?? '[]')
  const last = localStorage.getItem('pose')
  if (last) views.unshift(JSON.parse(last))
  const solar = !nav.inChart && !nav.inMap
  const modes = { orbit: 'Вращение', follow: 'Слежение', free: 'Свободный полёт', auto: 'Автооблёт' }
  if (
    !show(
      'camera',
      'Камера',
      (solar
        ? '<div class="camera-presets">' +
          Object.entries(modes)
            .map(
              ([m, title]) =>
                '<button class="pill ' +
                (m === current.mode ? 'active' : '') +
                '" data-control="' +
                m +
                '">' +
                title +
                '</button>',
            )
            .join('') +
          '</div><p>Вращение вокруг опорного объекта или слежение с поворотом на месте. В свободном полёте используйте стрелки или WASD, для высоты — Q и E. Колесо двигает камеру вперёд и назад.</p>' +
          (current.focus !== 'sun' ? option('sunlit', 'К освещённой стороне', icon(art.sun)) : '') +
          option('plane', 'В плоскость системы', icon(Crosshair))
        : option('auto', current.auto ? 'Остановить облёт' : 'Автоматический облёт', icon(art.auto))) +
        toggle('motion', 'Минимум движения', current.reducedMotion) +
        option('north', 'Север вверху', icon(art.north)) +
        option('frame', 'Исходный ракурс', icon(RotateCcw)) +
        option('save', 'Запомнить ракурс', icon(Star)) +
        views
          .map((v, index) =>
            option(
              index ? 'restore-' + index : 'restore',
              'Вид ' + (index + 1) + ' · ' + esc(label(view, v.id)) + ' · ' + nice(v.fov, 1) + '°',
              icon(Telescope),
            ),
          )
          .join('') +
        '<label class="row">Поле зрения<input type="range" ' +
        (isDeep(selected)
          ? 'min="0.01" max="90" step="0.01"'
          : isStar(selected)
            ? 'min="0.4" max="90" step="0.1"'
            : 'min="18" max="75"') +
        ' value="' +
        view.flight.camera.fov +
        '" id="fov"></label><p>Перетаскивайте мышью для вращения. Меняйте масштаб прокруткой или жестом на трекпаде.</p>',
    )
  )
    return
  for (const btn of content.querySelectorAll<HTMLElement>('[data-control]')) {
    btn.onclick = () => {
      nav.unlock()
      current.setMode(btn.dataset.control as typeof current.mode)
      close()
      if (current.mode === 'free') toast('Свободный полёт · стрелки или WASD · высота Q и E')
    }
  }
  const motion = content.querySelector<HTMLInputElement>('[data-key=motion]')!
  motion.onchange = () => {
    nav.observer.reducedMotion = current.reducedMotion = motion.checked
    localStorage.setItem('motion', motion.checked ? 'reduced' : 'full')
    if (motion.checked) current.auto = false
  }
  if ($('sunlit'))
    $('sunlit').onclick = () => {
      nav.unlock()
      current.orient('light', view.sun)
      close()
    }
  if ($('plane'))
    $('plane').onclick = () => {
      nav.unlock()
      const focus = current.focus
      current.align(
        view.worlds.reference(
          focus === 'moon'
            ? 'lunar'
            : parentView(focus) === 'jovian' && focus !== 'jupiter'
              ? 'jovian'
              : 'system',
        ),
      )
      close()
    }
  if ($('auto'))
    $('auto').onclick = () => {
      nav.unlock()
      current.auto = !current.auto
      close()
    }
  $('north').onclick = () => {
    view.flight.level()
    close()
  }
  $('frame').onclick = () => {
    $('reset').click()
    close()
  }
  $('save').onclick = () => {
    const pose = {
      ...nav.observer.pose(),
      target: selected,
      archive: !$('archive').hidden,
      images: view.layer.images,
    }
    localStorage.setItem('views', JSON.stringify(views.slice(0, 7)))
    localStorage.setItem('pose', JSON.stringify(pose))
    close()
    toast('Ракурс сохранён')
  }
  views.forEach((pose, index) => {
    $(index ? 'restore-' + index : 'restore').onclick = async () => {
      if (!isSky(pose.id) && !isMap(pose.id) && !view.at(pose.id, date())) {
        toast('Положение недоступно')
        return
      }
      await choose(pose.id)
      if (view.flight.focus === pose.id) {
        view.flight.restore(pose)
        if (isDeep(pose.id)) {
          view.layer.images = pose.images ?? true
          setArchive(view, pose.id, pose.archive ?? false)
        }
        if (pose.target !== undefined && pose.id !== pose.target && !nav.inChart)
          nav.inspect(pose.target)
      }
    }
  })
  $('fov').oninput = (e) => {
    view.flight.setFov(Number((e.target as HTMLInputElement).value))
  }
}
$('settings').onclick = () => {
  if (
    !show(
      'settings',
      'Настройки',
      `<button id="open-pilot" class="flat">Вернуться в 3D-атлас</button><label class="row">Разрешение<select id="resolution"><option value="auto">Авто</option><option value="1">Стандарт</option><option value="1.5">Высокое</option><option value="2">Retina</option></select></label>
    <label class="row">Экспозиция<input type="range" id="exposure" min=".25" max="2.5" step=".05" value="${view.parameters.exposure.value}"></label>
    <p>M — где я · Backspace — назад<br>P — пауза камеры в полёте<br>E — события и уведомления<br>K — глубокий космос<br>G — звёздный атлас · S — Солнечная система<br>Пробел — пауза · R — исходный ракурс<br>H — скрыть интерфейс · F — полный экран<br>L — слои · D — диагностика · ⌘ K — поиск</p>
    ${catalogInfo()}<details><summary>Источники и лицензии</summary><p>Карты NASA Blue Marble, Black Marble, LRO. Облака Solar System Scope, CC BY 4.0. Gaia DR3 · ESA, Gaia DPAC, CC BY-NC 3.0 IGO. HYG v4.1, David Nash, CC BY-SA 4.0. Данные USSPACECOM через CelesTrak. Планеты и спутники NASA / USGS и Solar System Scope. Эфемериды Astronomy Engine и JPL Horizons. Календарь Astronomy Engine. Вспышки NOAA SWPC GOES. Циркуляры NASA GCN, авторы указаны в оригиналах. Изображения архивные или реконструированные.</p><pre id="credits">Загрузка…</pre></details>`,
    )
  )
    return
  $('open-pilot').onclick = () => switchAtlas(false)
  const res = $('resolution') as HTMLSelectElement
  res.value = view.quality
  res.onchange = () => {
    view.quality = res.value
    view.resize()
  }
  $('exposure').oninput = (e) =>
    (view.parameters.exposure.value = Number((e.target as HTMLInputElement).value))
  refreshButton()
  const credits = $('credits')
  void Promise.all(
    [
      'deep/catalog/NOTICE.txt',
      'deep/fields/NOTICE.txt',
      'deep/compact/NOTICE.txt',
      'deep/redshift/NOTICE.txt',
      'stars/gaia/NOTICE.txt',
      'NOTICE.txt',
      'data/NOTICE.txt',
      'stars/NOTICE.txt',
      'planets/NOTICE.txt',
    ].map((f) => fetch('./' + f).then((r) => r.text())),
  )
    .then((text) => (credits.textContent = text.join('\n\n')))
    .catch(() => (credits.textContent = 'Не удалось прочитать NOTICE.txt'))
}
$('plus').onclick = () => {
  nav.unlock()
  view.flight.zoom(-0.34)
}
$('minus').onclick = () => {
  nav.unlock()
  view.flight.zoom(0.34)
}
$('reset').onclick = () => {
  if (isSky(selected)) return choose(selected)
  nav.unlock()
  view.flight.camera.fov = 38
  view.focus(view.flight.focus, date(), false, true)
}
$('fullscreen').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
function hide() {
  close()
  view.hidden = !view.hidden
  $('hud').classList.toggle('clean', view.hidden)
}
$('show').onclick = $('hide').onclick = hide
let hideTimer = 0
document.addEventListener('pointermove', () => {
  if (!view.hidden) return
  $('hud').classList.add('moving')
  clearTimeout(hideTimer)
  hideTimer = window.setTimeout(() => $('hud').classList.remove('moving'), 1800)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (view.hidden) hide()
    else if (!panel.hidden) close()
    else if (nav.inMap) nav.exit()
    else if (nav.inChart) nav.back()
    return
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    if (view.hidden) hide()
    search()
    return
  }
  if (
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLSelectElement
  )
    return
  if (nav.key(e)) {
    e.preventDefault()
    return
  }
  const map: Record<string, string> = {
    KeyM: 'where',
    KeyP: 'pause-flight',
    Backspace: 'nav-back',
    KeyE: 'events',
    KeyK: 'deep',
    KeyG: 'sky',
    KeyS: 'atlas',
    KeyH: 'hide',
    KeyR: 'reset',
    KeyD: 'diagnostics',
    KeyL: 'layers',
    KeyF: 'fullscreen',
    Space: 'play',
    Equal: 'plus',
    Minus: 'minus',
  }
  if (map[e.code]) {
    e.preventDefault()
    if (view.hidden && ['KeyM', 'KeyL', 'KeyD', 'KeyS', 'KeyG', 'KeyK', 'KeyE'].includes(e.code)) hide()
    if (!$(map[e.code]).hidden || (e.code === 'KeyM' && (nav.inMap || nav.sky.active)))
      $(map[e.code]).click()
  }
})
let drag = false,
  px = 0,
  py = 0,
  blocked = false
canvas.onpointerdown = (e) => {
  blocked = !panel.hidden || !$('archive').hidden
  close()
  canvas.setPointerCapture(e.pointerId)
  px = e.clientX
  py = e.clientY
  drag = false
}
canvas.onpointermove = (e) => {
  if (blocked || !canvas.hasPointerCapture(e.pointerId)) return
  if (!drag && Math.hypot(e.clientX - px, e.clientY - py) < 3) return
  drag = true
  nav.unlock()
  view.flight.spin(e.clientX - px, e.clientY - py)
  px = e.clientX
  py = e.clientY
}
canvas.onpointerup = (e) => {
  if (drag || blocked || e.button !== 0) return
  const target = view.pick(e.clientX, e.clientY)
  if (target === undefined) return
  if (isSky(target) || isMap(target)) {
    if (!nav.inMap) void choose(target, true, !isDeep(target) || target === selected)
  } else nav.inspect(target)
}
canvas.onwheel = (e) => {
  e.preventDefault()
  if (!$('archive').hidden) return
  nav.unlock()
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1
  view.flight.zoom(Math.max(-0.55, Math.min(0.55, e.deltaY * unit * (e.ctrlKey ? 0.017 : 0.0028))))
}
addEventListener('resize', () => {
  view.resize()
  nav.sky.update()
})
function mark(date: Date) {
  const showLabels = view.layer.labels && !view.cinematic && !view.hidden
  markDeep(view, selected, showLabels)
  $('markers').hidden = isSky(selected) || isMap(selected)
  if (isDeep(selected) || isMap(selected)) {
    $('sky-markers').hidden = true
    return
  }
  $('sky-markers').hidden = !isStar(selected) || !showLabels
  if (isStar(selected)) {
    if (showLabels)
      markStars(view.sky, selected, view.layer.stars, view.layer.gaia, (id) => choose(id, true, true))
    return
  }
  nav.labels(date, showLabels)
}
let fps = 0,
  frameMs = 0,
  ram = 0,
  frames = 0,
  measure = performance.now(),
  previous = measure
let uiFlight = view.flight,
  uiTime = -Infinity,
  slow = 0
function diagnostics() {
  if (!$('perf')) return
  const gl = view.renderer
  const data = rows([
    ['Кадры в секунду', nice(fps, 1) + ' FPS'],
    ['Средний кадр', nice(frameMs, 2) + ' мс'],
    ['Буфер', canvas.width + ' × ' + canvas.height],
    ['Вызовы отрисовки', gl.info.render.calls],
    ['Звёзды HYG', !isMap(selected) && view.layer.stars ? nice(view.sky.brightCount) : 0],
    ['Объекты 2MRS', isMap(selected) ? nice(view.web.rows.length) : 0],
    ['Глубокий космос · в поле', isSky(selected) ? nice(view.deep.spots.length) : 0],
    ['Gaia · в отрисовке', nice(view.sky.count)],
    ['Gaia · в памяти', nice(view.sky.stream.resident)],
    [
      'Ячейки · в кэше / всего',
      view.sky.stream.cached + ' / ' + (view.sky.stream.manifest?.tiles.length ?? '—'),
    ],
    ['Загрузка / ошибки', view.sky.stream.loading + ' / ' + view.sky.stream.failed],
    ['Порог Gaia G', view.layer.gaia ? nice(view.sky.limit, 2) : 'выкл.'],
    ['Спутники в пакете', view.dots.visible ? nice(view.count) : 0],
    ['Размер каталога', nice(view.satellites.size)],
    ['Сумма RSS', ram ? nice(ram) + ' МиБ' : 'нет данных'],
    [
      'Карты GPU ≈',
      nice((view.assets.gpuBytes + view.worlds.gpuBytes + view.deep.gpuBytes) / 2 ** 20) + ' МиБ',
    ],
    ['Карты планет', [...view.worlds.bodies.values()].filter((b) => b.params.atlas.value).length],
    ['Основные карты', view.assets.loaded + ' / 5'],
  ])
  $('perf').innerHTML =
    data +
    '<p>Полный объём занятой видеопамяти недоступен. Размер карт оценён по RGBA8 с mip-уровнями.</p><p>' +
    repo.message +
    '<br>' +
    (repo.current ? stamp(repo.current.updatedAt) : '') +
    '</p>'
}
$('diagnostics').onclick = () => {
  if (show('diagnostics', 'Диагностика', '<div id="perf"></div>')) diagnostics()
}
function render(now: number) {
  const dt = Math.max(0.0001, Math.min(0.1, (now - previous) / 1000))
  previous = now
  const d = date()
  const followed = nav.observer.focus
  view.tracked = view.satellites.get(
    typeof followed === 'number' ? followed : typeof selected === 'number' ? selected : 25544,
  )
  repo.tick(+d, now, clock.playing ? clock.rate : 0)
  nav.before(d, dt)
  view.render(d, dt)
  nav.transport()
  if (view.flight !== uiFlight || now - uiTime > 85) {
    uiFlight = view.flight
    $('hud').classList.toggle(
      'overlap',
      view.flight.eye.length() < EARTH * 2.7 || typeof view.flight.focus === 'number',
    )
    uiTime = now
    clock.update(d)
    if (!view.cinematic && !view.hidden) facts(view, selected, d)
    const range = view.flight.distance
    nav.readout(d)
    imageCredit(view, selected)
    if (isMap(selected))
      $('distance').lastElementChild!.textContent =
        'До центра · ' + nice(range / unitsPerMpc, 1) + ' Мпк'
    if (isSky(selected))
      $('distance').lastElementChild!.textContent =
        'Поле зрения · ' + nice(view.flight.camera.fov, view.flight.camera.fov < 0.1 ? 3 : 2) + '°'
    $('approach').hidden = selected !== 25544 || view.flight.focus !== 25544 || !view.at(25544, d)
    if (selected === 25544) {
      $('approach').textContent = view.flight.close ? 'К орбите' : 'К станции'
      if (view.flight.close)
        $('extra').textContent +=
          ' · ' +
          (view.station.state === 'ready'
            ? 'Виртуальный ракурс'
            : view.station.state === 'failed'
              ? 'Модель недоступна'
              : 'Загрузка МКС…')
    }
    const partialSky = !isMap(selected) && view.layer.gaia && view.sky.stream.incomplete
    $('suspended').hidden =
      !partialSky &&
      !(
        !isSky(selected) &&
        !isMap(selected) &&
        view.layer.satellites &&
        (repo.suspended ||
          (!view.count &&
            !!repo.current &&
            Math.abs(+d - Date.parse(repo.current.updatedAt)) > 15 * 86400000))
      )
    $('suspended').textContent = partialSky
      ? 'Не все данные Gaia доступны. Повторяем загрузку.'
      : repo.suspended
        ? 'Для показа каталога уменьшите скорость до 60× или нажмите паузу'
        : 'Вне срока действия орбитальных данных'
    const saturn = view.worlds.bodies.get('saturn')!
    if (saturn.params.profile.value || saturn.failed || now > 4000) $('loading').classList.add('done')
    if (view.assets.failed.length && !$('loading').dataset.failed) {
      $('loading').dataset.failed = '1'
      toast('Не удалось загрузить карты ' + view.assets.failed.join(', '))
    }
  }
  mark(d)
  frames++
  if (now - measure > 1000) {
    frameMs = (now - measure) / frames
    fps = 1000 / frameMs
    if (
      !qa &&
      view.quality === 'auto' &&
      view.assets.loaded === 5 &&
      document.visibilityState === 'visible'
    ) {
      slow = fps < 48 ? slow + 1 : 0
      if (slow >= 3 && view.pixelRatio > 1) {
        view.resize(Math.max(1, view.pixelRatio - 0.2))
        slow = 0
      }
    }
    measure = now
    frames = 0
    if ($('perf'))
      window.orbit?.memory().then((n) => {
        ram = n
        diagnostics()
      })
    diagnostics()
  }
  requestAnimationFrame(render)
}
view.focus('saturn', date(), true)
choose('saturn', false)
void repo.start().then(() => {
  if (repo.current && panel.dataset.for === 'search') $('query')?.dispatchEvent(new Event('input'))
})
requestAnimationFrame(render)
void events.start()
if (qa && new URLSearchParams(location.search).has('navigation')) {
  void import('./navigation-qa')
    .then(({ checkNavigation }) => checkNavigation(view, clock))
    .then((report) => window.orbit!.check('complete', report))
    .catch((e) => window.orbit!.check('failed', String(e)))
} else if (qa) void import('./qa').then(({ check }) => check(view, clock, repo))
