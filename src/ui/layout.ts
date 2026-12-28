import {
  createElement,
  type IconNode,
  Activity,
  CalendarDays,
  Bookmark,
  Camera,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clapperboard,
  Crosshair,
  Expand,
  Globe,
  Layers,
  Minus,
  Orbit,
  Pause,
  Plus,
  Radar,
  Rotate3D,
  Satellite,
  Search,
  Settings2,
  Star,
  Sparkles,
  Telescope,
  X,
  EyeOff,
  Compass,
  Clock3,
  Sun,
  Moon,
} from 'lucide'
export const byId = (id: string) => document.getElementById(id)!
export const icon = (node: IconNode, size = 18) =>
  createElement(node, { width: size, height: size, 'stroke-width': 1.68, 'aria-hidden': 'true' })
    .outerHTML
export const button = (id: string, name: string, node: IconNode, size = 19) =>
  `<button id="${id}" title="${name}" aria-label="${name}">${icon(node, size)}</button>`
export const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export const logo = `<svg width="41" height="41" viewBox="0 0 42 42" fill="none" aria-hidden="true">
<circle cx="21" cy="21" r="13.8" stroke="white" stroke-width="2.35"/>
<path d="M7.4 23.8C-7 41 13 34 27 23S46 2 31.7 11" stroke="white" stroke-width="1.7" stroke-linecap="round"/>
<circle cx="33.3" cy="17.4" r="3.6" fill="#86D8FF" stroke="#03060A" stroke-width="1.4"/></svg>`
export function layout() {
  byId('hud').innerHTML = `
    <div id="dragbar"></div>
    <header>
      <div class="brand">${logo}<b>ORBIT</b></div>
      <button id="search">${icon(Search, 17)}<span>Поиск объектов</span><kbd>⌘ K</kbd></button>
      <button id="events" class="flat" title="События · E" aria-label="События">${icon(CalendarDays, 18)}<span>События</span><i hidden></i></button>
      <nav class="box" id="modes">
        <button data-mode="science" class="active">${icon(Orbit)}Наука</button>
        <button data-mode="cinema">${icon(Clapperboard, 17)}Кино</button>
        <button data-mode="monitor">${icon(Radar, 18)}Мониторинг</button>
      </nav>
      <div id="utilities">
        <button id="deep" class="flat" title="Глубокий космос · K" aria-label="Глубокий космос">${icon(Telescope, 18)}<span>Космос</span></button>
        <button id="sky" class="flat" title="Звёздный атлас · G" aria-label="Звёздный атлас" aria-pressed="false">${icon(Sparkles, 17)}<span>Звёзды</span></button>
        <button id="atlas" class="flat" title="Солнечная система · S">${icon(Orbit, 18)}<span>Система</span>${icon(ChevronDown, 14)}</button>
        ${button('diagnostics', 'Диагностика · D', Activity, 20)}
        ${button('settings', 'Настройки', Settings2, 20)}
        <i></i>
        ${button('fullscreen', 'Во весь экран · F', Expand, 19)}
      </div>
    </header>
    <canvas id="chart" hidden></canvas>
    <div id="archive" hidden><img alt=""></div>
    <div id="image-credit" hidden></div>
    <section id="markers"></section>
    <section id="sky-markers" hidden></section>
    <section id="left">
      <div id="kind" class="micro"></div>
      <div id="object-heading"><h1 id="name"></h1>${button('favorite', 'В избранное', Bookmark, 21)}</div>
      <div id="facts"></div>
      <div id="extra"></div>
      <button id="details" class="flat">Об объекте ${icon(ChevronRight, 16)}</button>
      <button class="flat" id="recenter" hidden>${icon(Crosshair, 16)} В центр</button>
      <button class="flat" id="photo" hidden></button>
      <button id="approach" class="flat" hidden>К станции</button>
    </section>
    <button class="box" id="event-summary" hidden></button>
    <div id="suspended" hidden></div>
    <section id="jump"></section>
    <aside id="rail">
      <div class="box">${button('layers', 'Слои · L', Layers, 21)}${button('camera', 'Камера', Camera, 20)}${button('hide', 'Скрыть интерфейс · H', EyeOff, 19)}</div>
      <div class="box">${button('plus', 'Приблизить', Plus, 20)}${button('reset', 'Вернуть начальный ракурс · R', Crosshair, 20)}${button('minus', 'Отдалить', Minus, 20)}</div>
    </aside>
    <section id="distance">${icon(Crosshair, 16)}<span></span></section>
    <footer class="box">
      <button id="now" title="Вернуться к текущему времени"><i></i>Сейчас</button>
      <button id="time" title="Выбрать дату и время UTC">
        <span><b id="utc"></b> <em>UTC</em></span>
        <small id="date"></small>
      </button>
      <div class="divider"></div>
      <div id="transport">
        ${button('back', 'На 10 минут назад', ChevronsLeft, 21)}
        ${button('play', 'Пауза · Пробел', Pause, 17)}
        ${button('next', 'На 10 минут вперёд', ChevronsRight, 21)}
        <button id="speed"><span>1×</span>${icon(ChevronDown, 14)}</button>
      </div>
      <div id="timeline" role="slider" aria-label="Время UTC" tabindex="0">
        <div id="ticks"></div><div class="cursor"></div>
      </div>
    </footer>
    <section id="panel" class="box" hidden>
      <div class="panel-top"><h2 id="panel-title"></h2>${button('close', 'Закрыть · Esc', X, 19)}</div>
      <div id="content"></div>
    </section>
    <div id="message" hidden></div>
    <button id="show" title="Показать интерфейс · H">${icon(Globe, 18)} Интерфейс</button>
  `
}
export const art = {
  earth: Globe,
  moon: Moon,
  sun: Sun,
  sat: Satellite,
  star: Star,
  science: Telescope,
  auto: Rotate3D,
  north: Compass,
  time: Clock3,
}
