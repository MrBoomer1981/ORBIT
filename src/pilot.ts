import './ui/pilot.css'
import { copy, language } from './ui/atlas-language'
import { loadNeighborhood } from './astro/neighborhood'
import { Observatory } from './render/scene'
import { SpatialAtlas } from './render/spatial'
import { PilotUI } from './ui/pilot'
import { byId as $ } from './ui/layout'
import { switchAtlas } from './start'

async function start() {
  document.documentElement.lang = language()
  const view = new Observatory($('viewport'))
  const [stars] = await Promise.all([loadNeighborhood(), view.deep.ready])
  view.compute(new Date())
  const atlas = new SpatialAtlas(view, stars)
  const ui = new PilotUI(view, atlas, () => switchAtlas(true))
  let previous = performance.now()
  function draw(now: number) {
    const dt = Math.max(0.0001, Math.min(0.08, (now - previous) / 1000))
    previous = now
    if (ui.sky.active) ui.sky.render(dt)
    else view.render(new Date(), dt, atlas)
    ui.update()
    if (view.assets.loaded || view.assets.failed.length || now > 3500) $('loading').classList.add('done')
    requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)
  if (new URLSearchParams(location.search).has('neighborhood') && window.orbit) {
    const { checkNeighborhood } = await import('./neighborhood-qa')
    const report = await checkNeighborhood(view, atlas)
    await window.orbit.check('complete', report)
  }
}
start().catch((e) => {
  console.error(e)
  if (new URLSearchParams(location.search).has('neighborhood'))
    void window.orbit?.check('failed', String(e))
  $('loading').classList.remove('done')
  const t = copy[language()]
  $('loading').innerHTML = '<p>' + t.error + '</p><button>' + t.classic + '</button>'
  $('loading').style.pointerEvents = 'auto'
  $('loading').querySelector('button')!.onclick = () => switchAtlas(true)
})
