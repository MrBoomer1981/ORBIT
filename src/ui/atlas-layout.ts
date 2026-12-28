import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Earth,
  Galaxy,
  EyeOff,
  House,
  Image,
  Layers,
  Menu,
  Minus,
  Orbit,
  Pin,
  Plus,
  Search,
  Sparkles,
  Sun,
  Telescope,
  X,
  type IconNode,
} from 'lucide'
import { byId as $, icon, logo } from './layout'
import type { Copy, Label } from './atlas-language'

const label = (key: Label) => '<span data-label="' + key + '"></span>'
const tool = (id: string, key: Label, glyph: IconNode, size = 18) =>
  `<button id="pilot-${id}" data-tip="${key}">${icon(glyph, size)}</button>`
const toggle = (key: Label, id: string = key) =>
  `<button id="pilot-${id}" role="switch">${label(key)}<i></i></button>`

export function mountAtlas() {
  const root = $('hud')
  root.id = 'pilot'
  root.innerHTML = `
    <div id="dragbar"></div>
    <canvas id="sky-guides" hidden></canvas>
    <div id="pilot-labels"></div>
    <div id="pilot-caption">
      <div id="pilot-context" class="eyebrow"></div>
      <div id="pilot-title"></div>
      <div id="pilot-range"></div>
    </div>
    <nav id="pilot-path" data-tip="shortcuts">
      <button id="pilot-earth">${icon(Earth, 16)}${label('earth')}</button>
      <button id="pilot-system">${icon(Orbit, 17)}${label('system')}</button>
      <button id="pilot-stars">${icon(Sparkles, 16)}${label('stars')}</button>
      <button id="pilot-galaxy">${icon(Galaxy, 16)}${label('disk')}</button>
    </nav>
    <div id="pilot-views" class="pane" data-tip="angles" role="group" hidden>
      <button id="pilot-top">${label('top')}</button>
      <button id="pilot-edge">${label('edge')}</button>
    </div>
    <div id="pilot-scale" data-tip="scale" role="group"><span></span><i></i></div>
    <div id="pilot-zoom">
      ${tool('plus', 'zoomIn', Plus)}${tool('minus', 'zoomOut', Minus)}
      ${tool('sun', 'sun', Sun, 17)}
    </div>
    <div id="pilot-side">
      <section id="pilot-action" class="pane" aria-labelledby="pilot-name" hidden>
        <div class="summary-head">
          <span id="pilot-type" class="eyebrow"></span>
          ${tool('save', 'save', Bookmark, 17)}${tool('pin', 'pin', Pin, 17)}${tool('clear', 'collapse', X)}
        </div>
        <div id="pilot-heading">
          <h1 id="pilot-name"></h1>
          <div id="pilot-group"></div>
        </div>
        <nav id="pilot-tabs" hidden>
          <button id="pilot-summary"></button>
          <button id="pilot-story"></button>
          <button id="pilot-compare"></button>
        </nav>
        <div id="pilot-body" data-scroll>
          <div id="pilot-chart" role="img">
            <div class="ticks" aria-hidden="true"><i></i></div>
            <div class="ends"><span>0</span><span id="pilot-max"></span></div>
          </div>
          <div id="pilot-stat"></div>
          <section id="pilot-guide" hidden></section>
          <dl id="pilot-data" hidden></dl>
          <div id="pilot-sources" hidden></div>
        </div>
        <div id="pilot-actions" class="summary-actions">
          <button id="pilot-explore">${label('explore')}${icon(ArrowRight, 16)}</button>
          <button id="pilot-details" aria-controls="pilot-data">${label('details')}${icon(ChevronDown, 14)}</button>
          <button id="pilot-image" hidden>${icon(Image, 16)}<span></span></button>
        </div>
      </section>
      <button id="pilot-reopen" data-tip="summary" class="pane" hidden><span></span>${icon(ChevronRight, 16)}</button>
      <section id="pilot-family" class="pane" hidden>
        <button id="pilot-overview" data-tip="overview"><span class="eyebrow"></span>${icon(Orbit, 17)}</button>
        <div id="pilot-members" data-scroll></div>
      </section>
    </div>
    <aside id="pilot-comparisons" class="pane" hidden></aside>
    <div id="pilot-model" hidden></div>
    <div class="pilot-top">
      <div class="brand">${logo}<b>ORBIT</b></div>
      <button id="pilot-search" aria-controls="pilot-finder">${icon(Search, 16)}${label('search')}<kbd>⌘ K</kbd></button>
      <button id="pilot-sky" data-tip="skyTip">${icon(Telescope, 17)}${label('sky')}</button>
      <button id="pilot-pause" hidden></button>
      <div class="pilot-tools">
        ${tool('back', 'back', ArrowLeft, 19)}${tool('home', 'home', House)}<i></i>
        ${tool('layers', 'layers', Layers)}
        <button id="pilot-language" data-tip="switchLanguage"></button>
        ${tool('menu', 'menu', Menu, 20)}
      </div>
    </div>
    <section class="pane popover" id="pilot-finder" hidden>
      <div class="query">${icon(Search)}<input id="pilot-query" type="text" autocomplete="off" spellcheck="false">${tool('cancel', 'close', X)}</div>
      <div class="filters"><button id="pilot-all">${label('all')}</button><button id="pilot-objects">${label('sky')}</button><button id="pilot-saved">${icon(Bookmark, 14)}${label('saved')}</button></div>
      <div id="pilot-results" data-scroll></div>
    </section>
    <section class="pane popover options" id="pilot-map" hidden>
      ${toggle('labels', 'label-toggle')}${toggle('orbits')}${toggle('landmarks')}
    </section>
    <section class="pane popover options" id="pilot-settings" hidden>
      ${toggle('motion')}
      <button id="pilot-hide">${label('hide')}${icon(EyeOff, 16)}</button>
      <button id="pilot-info">${label('help')}${icon(CircleHelp, 17)}</button>
      <button id="pilot-classic">${label('classic')}${icon(ArrowUpRight, 17)}</button>
    </section>
    <dialog id="pilot-help" class="pane" aria-labelledby="pilot-help-title" data-scroll>
      ${tool('close', 'close', X)}
      <h2 id="pilot-help-title">${label('help')}</h2>
      <p>${label('control')}</p><p>${label('keyboard')}</p>
      <p>${label('skyHelp')}</p><p id="pilot-catalog"></p>
      <p>${label('aboutDisk')}</p>
      <small>Gaia DR3 · ESA, Gaia DPAC · CC BY-NC 3.0 IGO<br>HYG v4.1 · David Nash / Astronexus · CC BY-SA 4.0<br>${label('credits')}</small>
    </dialog>
    <dialog id="pilot-viewer" aria-labelledby="viewer-title" data-scroll>
      <div class="viewer-head"><div class="eyebrow" id="viewer-type"></div>
        <button id="viewer-language" data-tip="switchLanguage"></button>
        <button id="viewer-close" data-tip="close">${icon(X, 20)}</button>
      </div>
      <img id="viewer-image" alt="">
      <div class="viewer-caption">
        <h2 id="viewer-title"></h2>
        <p id="viewer-caption"></p>
        <div id="viewer-credit"></div>
      </div>
    </dialog>
    <div id="pilot-alert" role="alert" hidden></div>`
  return root
}

export function tip(el: HTMLElement, value: string) {
  el.title = value
  el.setAttribute('aria-label', value)
}
export function localize(root: HTMLElement, t: Copy) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-label]'))
    el.textContent = t[el.dataset.label as Label]
  for (const el of root.querySelectorAll<HTMLElement>('[data-tip]')) tip(el, t[el.dataset.tip as Label])
  const input = $('pilot-query') as HTMLInputElement
  input.placeholder = t.query
  input.setAttribute('aria-label', t.query)
}
