import { archive, deepLabel, deepType, distanceLy } from '../engine/deep'
import { constellation, skyRegion } from '../engine/sky-context'
import { deepUpdatedAt } from '../astro/deep'
import { redshiftSurvey } from '../astro/redshift'
import { planets } from '../astro/planets'
import { visitors } from '../astro/visitors'
import {
  AU,
  isPlanet,
  isStar,
  isDeep,
  isMap,
  isSky,
  isVisitor,
  isOverview,
  classification,
  planetIds,
  visitorIds,
  overviews,
  trackIds,
  type Overview,
} from '../engine/destinations'
import { solarVisibility } from '../astro'
import type { Observatory } from '../render/scene'
import type { Target } from '../render/camera'
import { satelliteState } from '../science/satellites'
import { byId as $, esc } from './layout'
import { stamp } from './time'
import { starLabel } from './stars'
import { starPosition } from '../render/sky'
export const nice = (n: number, d = 0) =>
  n.toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d })
export const km = (n: number) =>
  n >= 1e9 ? nice(n / 1e9, 3) + ' млрд км' : n >= 1e6 ? nice(n / 1e6, 2) + ' млн км' : nice(n) + ' км'
export const rows = (entries: (string | number)[][]) =>
  entries.map(([key, value]) => `<div class="row"><span>${key}</span><b>${value}</b></div>`).join('')
export const names: Record<string, string> = {
  ...Object.fromEntries(planetIds.map((id) => [id, planets[id].name])),
  ...Object.fromEntries(visitorIds.map((id) => [id, visitors[id].name])),
  ...Object.fromEntries(Object.entries(overviews).map(([id, obj]) => [id, obj.name])),
  earth: 'Земля',
  sun: 'Солнце',
  moon: 'Луна',
  25544: 'МКС',
  20580: 'Хаббл',
  48274: 'Тяньгун',
}
export const toId = (s: string) => (Number.isInteger(+s) ? +s : (s as Target))
export const label = (view: Observatory, target: Target) =>
  isDeep(target)
    ? view.deep.lookup.has(target)
      ? deepLabel(view.deep.lookup.get(target)!)
      : target.slice(4).toUpperCase()
    : isMap(target)
      ? target === 'web'
        ? 'Галактики'
        : '2MRS ' + target.slice(4)
      : isStar(target)
        ? starLabel(view.sky, target)
        : (names[target] ??
          (typeof target === 'number' ? view.satellites.get(target)?.name : undefined) ??
          'NORAD ' + target)
export const option = (id: string, text: string, svg = '') =>
  `<button id="${id}" class="option">${svg}${text}</button>`
let lastStats = ''
export function facts(view: Observatory, target: Target, date: Date) {
  const sun = km(view.sun.length()),
    moon = km(view.moon.length())
  let status = '',
    kind = '',
    details = '',
    stats = ''
  if (isMap(target)) {
    const row = view.web.find(target)
    kind = row ? 'Галактика · 2MRS' : '3D-карта · 2MRS'
    stats = row
      ? rows([
          ['Красное смещение z', nice(row.redshift, 6)],
          ['Скорость cz', nice(row.velocity) + ' км/с'],
          ['Радиус cz / H₀', '≈ ' + nice(row.distanceMpc, 2) + ' Мпк'],
          ['Величина Kₛ', nice(row.kMag, 2)],
        ])
      : rows([
          ['В выборке', nice(view.web.rows.length)],
          ['До 100 Мпк', nice(view.web.within100)],
          ['H₀', '70 км/с/Мпк'],
        ]) + '<div class="web-legend"><span>30</span><i></i><span>215 Мпк</span></div>'
    status = row ? 'Положение по красному смещению' : 'Вращайте карту и выбирайте галактики'
    details =
      (row
        ? rows([
            ['Прямое восхождение', nice(row.ra, 5) + '°'],
            ['Склонение', nice(row.dec, 5) + '°'],
            ['Ошибка cz', row.velocityError === null ? '—' : nice(row.velocityError) + ' км/с'],
            ['Ошибка Kₛ', nice(row.kMagError, 3)],
          ]) +
          '<p class="source-id">' +
          esc(row.source + ' · ' + row.reference) +
          '</p>'
        : '') +
      '<div class="micro">2MASS Redshift Survey</div><p>Huchra et al. (2012) · CDS/VizieR · J2000 · ' +
      stamp(redshiftSurvey.updatedAt) +
      '. Включены записи с положительным cz. Из-за пыли в плоскости Галактики и предела яркости обзор неполный.</p>' +
      '<p>Цвет показывает радиус от Млечного Пути, от голубого к оранжевому. Окружности в экваториальной плоскости имеют радиусы 50, 100 и 200 Мпк. Размер точек зависит от величины Kₛ.</p>' +
      '<p>z = cz / c. Радиус оценён по барицентрическому cz при H₀ = 70 км/с/Мпк. Собственные скорости галактик искажают эту оценку, особенно вблизи нас и в скоплениях. Положение фиксировано для всех дат.</p>'
  } else if (isDeep(target)) {
    const o = view.deep.lookup.get(target)
    if (!o) return
    const item = archive[target]
    const field = view.deep.fields.get(target)
    const ly = distanceLy(target)
    kind = deepType(o) + (deepLabel(o) !== o.designation && !item ? ' · ' + o.designation : '')
    const axes = o.major ? nice(o.major, 2) + '′' + (o.minor ? ' × ' + nice(o.minor, 2) + '′' : '') : '—'
    const dist = ly
      ? '≈ ' +
        (ly >= 1e6 ? nice(ly / 1e6, Number.isInteger(ly / 1e6) ? 0 : 1) + ' млн' : nice(ly)) +
        ' св. лет'
      : '—'
    const mag = o.mag !== null ? nice(o.mag, 2) + ' ' + o.band : '—'
    const coords = [
      ['Прямое восхождение', nice(o.ra, 5) + '°'],
      ['Склонение', nice(o.dec, 5) + '°'],
    ]
    const primary = item?.mass
      ? ['Масса', '≈ ' + item.mass + ' M☉']
      : item?.period
        ? ['Период', '≈ ' + item.period + ' мс']
        : o.mag !== null
          ? ['Звёздная величина', mag]
          : o.redshift !== null
            ? ['Красное смещение z', nice(o.redshift, 5)]
            : ['Созвездие', o.constellation]
    stats =
      '<div id="sky-region">' +
      esc(skyRegion(o)) +
      '</div>' +
      rows([
        ['Созвездие', esc(constellation(o))],
        ly ? ['От Земли', dist] : ['Угловой размер', axes],
        ...(primary[0] === 'Созвездие' ? [] : [primary]),
        ...(field ? [['Ширина снимка', nice(field.width, field.width < 0.1 ? 3 : 2) + '°']] : []),
      ])
    status =
      item && $('archive').dataset.error
        ? 'Не удалось открыть снимок'
        : item && !$('archive').hidden
          ? 'Архив · отдельный масштаб'
          : field && view.layer.images
            ? view.deep.state === 'error'
              ? 'Снимок недоступен'
              : view.deep.state === 'ready'
                ? 'Архив · ' + field.survey
                : 'Загрузка снимка…'
            : !view.layer.deep
              ? 'Метки каталога отключены'
              : o.major
                ? 'Положение и размер · J2000'
                : 'Положение · J2000'
    const source = item
      ? (item.mass ? 'EHT / ESO · ICRS' : 'NASA / Chandra · J2000') + ' · 19.12.2026'
      : target === 'dso-coma'
        ? 'SIMBAD · NASA · J2000 · 19.12.2026'
        : 'OpenNGC · J2000 · Mattia Verga · CC BY-SA 4.0 · ' + stamp(deepUpdatedAt)
    details =
      '<p class="source-id">' +
      esc(
        [o.designation, ...o.aliases.filter((s) => s !== deepLabel(o) && s !== deepType(o))].join(' · '),
      ) +
      '</p>' +
      rows([
        ['Созвездие', esc(constellation(o)) + ' · ' + o.constellation],
        ...coords,
        ['Расстояние', dist],
        ['Угловой размер', axes],
        ['Позиционный угол', o.angle !== null ? nice(o.angle) + '°' : '—'],
        ['Звёздная величина', mag],
        ['Красное смещение z', o.redshift !== null ? nice(o.redshift, 6) : '—'],
        ['Лучевая скорость', o.velocity != null ? nice(o.velocity) + ' км/с' : '—'],
        ['Морфология', esc(o.morphology ?? '—')],
      ]) +
      '<p>' +
      source +
      '. Координаты фиксированы. Прочерк означает отсутствие данных в выборке. Погрешности не указаны.</p>' +
      (ly && !item && target !== 'dso-coma'
        ? '<p>Расстояние округлено по данным ' +
          (target === 'dso-m87' ? 'ESO / EHT' : 'NASA / Hubble') +
          '.</p>'
        : '') +
      (item
        ? '<p>' +
          item.caption +
          ' · ' +
          esc(item.credit) +
          '. Изображение показано отдельно от карты неба.</p>'
        : field
          ? '<p>Архив · ' +
            esc(field.survey) +
            ' · ICRS · ' +
            stamp(view.deep.fieldsUpdatedAt) +
            ' · ' +
            esc(field.credit) +
            '. Привязка снимка к небу приближённая. Яркость и границы скорректированы.</p>'
          : '<p>Снимка нет. Кольцо отмечает центр. Пунктир показывает каталожный размер, если он известен. Без позиционного угла показан круг по большой оси.</p>') +
      (o.id === 'dso-m101'
        ? '<p>В OpenNGC спорное обозначение M 102 отнесено к M 101. NGC 5866 доступна отдельно.</p>'
        : '')
  } else if (isStar(target)) {
    const star = view.sky.selected
    if (!star) return
    const pos = starPosition(star, date)
    const gaia = 'g' in star
    const mag = gaia ? star.g : star.magnitude
    const dist = pos.distancePc
    const id = gaia ? 'Gaia DR3 ' + star.id : 'HYG ' + star.id
    const frame = gaia ? 'ICRS' : 'EQJ'
    kind = 'Звезда · ' + classification(target)
    stats = rows([
      [
        'Расстояние',
        dist === null ? 'нет оценки' : '≈ ' + nice(dist * 3.26156, dist < 10 ? 2 : 1) + ' св. лет',
      ],
      ['Звёздная величина ' + (gaia ? 'G' : 'V'), nice(mag, 2)],
      ['Прямое восхождение', nice(pos.ra, 5) + '°'],
      ['Склонение', nice(pos.dec, 5) + '°'],
    ])
    const enabled = gaia ? view.layer.gaia : view.layer.stars
    const motion =
      gaia && star.pmra === null ? 'Эпоха J2016.0' : +date > Date.now() + 1000 ? 'Прогноз' : 'Расчёт'
    status = enabled ? frame + ' · ' + motion : 'Слой звезды отключён'
    if (gaia && enabled && mag > view.sky.limit) status += ' · Вне порога G'
    const measure = (v: number | null, d: number, unit = '') => (v === null ? '—' : nice(v, d) + unit)
    details =
      '<p class="source-id">' +
      id +
      '</p>' +
      rows([
        ['Расстояние', measure(dist, 2, ' пк')],
        [gaia ? 'Цвет BP − RP' : 'Цвет B − V', measure(gaia ? star.bpRp : star.bv, 3)],
      ])
    if (gaia) {
      const archive = view.sky.stream.manifest
      details +=
        rows([
          ['Параллакс', measure(star.parallax, 3, ' mas')],
          ['Ошибка параллакса', measure(star.parallaxError, 3, ' mas')],
          ['Движение μα*', measure(star.pmra, 2, ' mas/год')],
          ['Движение μδ', measure(star.pmdec, 2, ' mas/год')],
          ['Лучевая скорость', measure(star.radialVelocity, 2, ' км/с')],
          ['Температура', measure(star.teff, 0, ' K')],
          ['Светимость', measure(star.luminosity, 3, ' L☉')],
          ['RUWE', measure(star.ruwe, 3)],
        ]) +
        '<div class="micro">Архив ESA · Gaia DR3</div><p>ESA, Gaia DPAC · ICRS · J2016.0 TCB. ' +
        (archive ? 'Загружено ' + stamp(archive.updatedAt) + '. ' : '') +
        'Температура и светимость получены из моделей GSP-Phot и FLAME. Прочерк означает отсутствие данных.</p>' +
        '<p>Расстояние оценено по положительному параллаксу с отношением сигнал/шум от 10. Указана каталожная ошибка параллакса. Недостающие компоненты скорости приняты равными нулю.</p>'
    } else {
      details +=
        '<div class="micro">Архив HYG 4.1</div><p>David Nash / Astronexus · EQJ · J2000.0. Выборка от 19.12.2026. Положение рассчитано по векторам положения и скорости. Погрешности расстояния в выборке отсутствуют.</p>'
    }
    details +=
      '<p>На карте показаны направления без годичного параллакса и аберрации. Цвет и размер точек условны.</p>'
  } else if (isPlanet(target)) {
    kind = classification(target)
    const p = planets[target],
      pos = view.worlds.position(target)!,
      host = view.at(p.parent, date)!
    const parent = host.distanceTo(pos)
    const state = view.worlds.states[target]
    const moonlet = p.parent === 'jupiter'
    const map =
      moonlet || target === 'mercury' || target === 'mars'
        ? 'Архив NASA / USGS'
        : 'Реконструкция · Solar System Scope'
    const body = view.worlds.bodies.get(target)!
    status = body.failed ? 'Не удалось загрузить карту' : body.loading ? 'Загрузка карты…' : ''
    stats = rows([
      ['Средний радиус', nice(p.meanRadius, p.meanRadius < 5000 ? 1 : 0) + ' км'],
      [moonlet ? 'До Юпитера' : 'До Солнца', km(parent)],
      ['До Земли', km(pos.length())],
      ['Скорость', nice(state.speed, 2) + ' км/с'],
    ])
    const period =
      p.periodDays > 1000 ? nice(p.periodDays / 365.25, 2) + ' зем. г.' : nice(p.periodDays, 2) + ' сут'
    details =
      rows([
        ['NAIF ID', p.naif],
        ['Период обращения', period],
        ['Полярный радиус', km(p.polar)],
        ['До Солнца', nice(view.sun.distanceTo(pos) / AU, 4) + ' а.е.'],
        ['Свет до Земли', nice(pos.length() / 299792.458 / 60, 1) + ' мин'],
      ]) +
      '<p>Скорость относительно ' +
      (moonlet ? 'Юпитера' : 'Солнца') +
      '. Положение и ориентация рассчитаны на выбранный момент.</p>' +
      '<div class="micro">Карта</div><p>' +
      map +
      '. ' +
      (moonlet
        ? 'Мозаики Galileo и Voyager. Части полярных областей без наблюдений затемнены.'
        : target === 'mars'
          ? 'Мозаика Viking с реконструкцией цвета.'
          : target === 'mercury'
            ? 'Монохромная мозаика MESSENGER.'
            : 'Условный рисунок облаков. Карта не отражает текущую погоду.') +
      '</p>' +
      (target === 'neptune'
        ? '<p>Синий цвет исходной текстуры ослаблен. Цвет облаков приблизительный.</p>'
        : '') +
      (target === 'saturn'
        ? '<p>Кольца показаны с тенью планеты и собственной тенью на облаках. Радиальный профиль Solar System Scope иллюстративный.</p>'
        : '')
  } else if (isVisitor(target)) {
    const info = visitors[target],
      state = view.worlds.probes.get(target)
    kind = classification(target)
    status = state
      ? (info.type === 'mission' ? 'Прогноз миссии' : +date > Date.now() ? 'Прогноз' : 'Расчёт') +
        ' · JPL Horizons'
      : ''
    if (state) {
      const dist = state.position.distanceTo(view.sun)
      stats = rows([
        ['До Солнца', nice(dist / AU, 3) + ' а.е.'],
        ['До Земли', km(state.position.length())],
        ['Скорость', nice(state.speed, 2) + ' км/с'],
        ['Свет до Земли', nice(state.position.length() / 299792.458 / 60, 1) + ' мин'],
      ])
    } else stats = '<p>Нет покрытия на выбранную дату.</p>' + option('coverage', 'К доступной дате')
    details =
      '<p>' +
      esc(info.source) +
      ' · ' +
      esc(info.solution) +
      '</p><div class="micro">Интервал эфемерид</div><p>' +
      stamp(info.start) +
      ' —<br>' +
      stamp(info.end) +
      '</p><p>Шаг таблицы — ' +
      info.stepDays +
      ' сут. Загружено ' +
      stamp(info.updatedAt) +
      '.</p><p>Интерполяция положений и скоростей относительно Солнца в ICRF. Маркер указывает положение объекта. Размер условный. Линия ограничена интервалом таблицы.</p>'
  } else if (isOverview(target)) {
    kind = 'Обзор орбит'
    const center = target === 'jovian' ? 'Юпитер' : target === 'lunar' ? 'Земля' : 'Солнце'
    const captions: Record<Overview, string> = {
      lunar: 'Земля, орбита Луны и околоземные аппараты.',
      jovian: 'Орбиты Ио, Европы, Ганимеда и Каллисто.',
      inner: 'Орбиты Меркурия, Венеры, Земли и Марса.',
      reach: 'Вояджер-1 и Новые горизонты. Показаны прогнозы JPL Horizons.',
      minor: 'Церера, Веста, Эрос и две кометы. Янтарным показаны их траектории.',
      system: 'Орбиты всех восьми планет вокруг Солнца.',
    }
    const paths = trackIds(target)
    const available = paths.filter((id) => view.worlds.probes.has(id)).length
    const text =
      paths.length > 0 && available === 0
        ? 'На выбранную дату нет траекторий JPL. Выберите дату в 2025–2033 гг. для полного набора.'
        : captions[target]
    stats =
      '<p>' +
      text +
      '</p><div class="view-list">' +
      (Object.keys(overviews) as Overview[])
        .filter((k) => k !== target)
        .map((k) => '<button data-map="' + k + '">' + overviews[k].name + ' <span>↗</span></button>')
        .join('') +
      '</div>'
    status = 'Центр · ' + center
    if (paths.length) status += ' · Траектории JPL ' + available + ' из ' + paths.length
    details =
      '<p>Орбиты планет и спутников рассчитаны на один звёздный период каждого тела. Масштаб единый, размеры меток условные. Нажмите на метку для выбора цели.</p>' +
      (paths.length
        ? '<p>Янтарные линии показывают доступные участки траекторий JPL Horizons за 2024–2034 гг. Будущие положения рассчитаны по модели.</p>'
        : '')
  } else if (target === 'earth') {
    kind = 'Планета'
    stats = rows([
      ['Средний радиус', '6 371 км'],
      ['Звёздные сутки', '23 ч 56 мин'],
      ['До Луны', moon],
      ['До Солнца', sun],
    ])
    details = rows([
      ['Система', 'Солнечная'],
      ['Экваториальный радиус', '6 378,137 км'],
      ['Полярный радиус', '6 356,752 км'],
      ['Эллипсоид', 'WGS 84'],
    ])
  } else if (target === 'moon') {
    kind = 'Естественный спутник'
    stats = rows([
      ['Средний радиус', '1 737,4 км'],
      ['До Земли', moon],
      ['До Солнца', km(view.moon.distanceTo(view.sun))],
      ['Период обращения', '27,32 сут'],
    ])
    const lit = 50 * (1 - view.moon.clone().normalize().dot(view.sun.clone().sub(view.moon).normalize()))
    details = rows([
      ['Видимая освещённая доля', nice(lit, 1) + ' %'],
      ['Свет Солнца у Луны', nice(view.parameters.moonLight.value * 100, 1) + ' %'],
    ])
  } else if (target === 'sun') {
    kind = 'Звезда'
    stats = rows([
      ['Номинальный радиус', '695 700 км'],
      ['До Земли', sun],
      ['Свет до Земли', nice(view.sun.length() / 299792.458, 1) + ' с'],
    ])
    details =
      '<p>Иллюстративная карта Solar System Scope (CC BY 4.0) с потемнением к краю. Цвет и экспозиция подобраны для экрана. Изображение фотосферы в реальном времени не используется.</p>'
  } else {
    const sat = view.satellites.get(target)
    if (!sat) return
    const s = satelliteState(sat, date)
    kind = 'NORAD ' + target + ' · ' + sat.category
    stats = s
      ? rows([
          ['Высота', nice(s.altitudeKm, 1) + ' км'],
          ['Скорость', nice(s.speedKmS, 2) + ' км/с'],
          ['Широта', nice(s.latitude, 2) + '°'],
          ['Долгота', nice(s.longitude, 2) + '°'],
        ])
      : '<p>Для этой даты нет надёжных элементов орбиты.</p>' + option('epoch', 'К дате каталога')
    status = s
      ? (s.dataType === 'Predicted' ? 'Прогноз' : 'Расчёт') +
        ' SGP4' +
        (s.stale ? ' · Элементы устарели' : '')
      : ''
    details =
      '<p>' +
      esc(sat.name) +
      ' · NORAD ' +
      target +
      '</p>' +
      rows([
        ['Наклонение', nice(sat.inclination, 3) + '°'],
        ['Период', nice(sat.periodMin, 2) + ' мин'],
        ['Перигей', km(sat.perigeeKm)],
        ['Апогей', km(sat.apogeeKm)],
        ...(s
          ? [
              [
                'Видимость Солнца',
                nice(
                  100 *
                    solarVisibility(
                      [s.position.x, s.position.y, s.position.z],
                      view.eph.sun,
                      view.eph.moon,
                    ),
                  1,
                ) + ' %',
              ],
            ]
          : []),
      ]) +
      '<div class="micro">Орбитальные данные</div><p>Эпоха элементов<br>' +
      stamp(sat.epoch) +
      '</p><p>USSPACECOM через CelesTrak GP · SGP4, TEME → ECEF по GMST. Погрешность не указана. Категория определена по названию.</p><p>Сплошная линия показывает расчёт за прошедшие полвитка, пунктир — прогноз на следующие полвитка. Телеметрия аппарата недоступна.</p>'
  }
  if (target === 25544)
    details +=
      '<p>Модель NASA VTAD · архивная конфигурация. Ориентация условная, направление задано по движению станции над Землёй.</p>'
  if (
    typeof target !== 'number' &&
    !isVisitor(target) &&
    !isSky(target) &&
    !isMap(target) &&
    +date > Date.now() + 1000
  )
    status = status ? 'Прогноз · ' + status : 'Прогноз'
  if (typeof target !== 'number' && !isVisitor(target) && !isSky(target) && !isMap(target)) {
    details +=
      '<div class="micro">Модель</div><p>Astronomy Engine · геометрические положения в ECEF. Расстояния между центрами тел. Вращение Земли с приближением UT1 ≈ UTC.</p>'
  }
  if (target === 'earth' || target === 'moon' || typeof target === 'number')
    details +=
      '<div class="micro">Визуализация</div><p>Архивные карты NASA Blue Marble (08.2004), Black Marble (2016), LRO и реконструкция облаков Solar System Scope (CC BY 4.0). Звёзды HYG 4.1 · David Nash, CC BY-SA 4.0 и Gaia DR3 · ESA, Gaia DPAC.</p>'
  const name = label(view, target)
  const size = name.length
  const catalogId =
    (isStar(target) && name.startsWith('Gaia DR3 ')) || (isMap(target) && target !== 'web')
  $('name').textContent = catalogId ? name.replace('DR3 ', 'DR3\n').replace('2MRS ', '2MRS\n') : name
  $('name').classList.toggle('catalog-id', catalogId)
  $('name').classList.toggle('small', size > 8)
  $('name').classList.toggle('medium', size >= 6 && size <= 8)
  $('kind').textContent = kind
  if (lastStats !== stats) {
    $('facts').innerHTML = stats
    lastStats = stats
  }
  $('extra').textContent = status
  const info = $('readout')
  if (info && info.innerHTML !== details) info.innerHTML = details
}
