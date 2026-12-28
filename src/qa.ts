import type { Observatory } from './render/scene'
import type { Repository } from './engine/catalog'
import type { Bundle } from './monitor/types'
import type { Timeline } from './ui/time'
import { byId as $ } from './ui/layout'
import { isMap, isPlanet, type Target } from './engine/destinations'
import { alcyone, proxima, barnard } from './ui/stars'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const verify = (ok: unknown, label: string) => {
  if (!ok) throw new Error(label)
}
const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
export async function check(view: Observatory, clock: Timeline, repo: Repository) {
  const snapshot = window.orbit!.check
  const click = (selector: string) => {
    const b = document.querySelector<HTMLElement>(selector)
    if (!b) throw Error('Missing button ' + selector)
    b.click()
  }
  async function arrival(id: Target) {
    const limit = performance.now() + 8000
    while ((view.flight.rolling || view.flight.focus !== id) && performance.now() < limit) await frame()
    await wait(140)
    verify(view.flight.focus === id && !view.flight.rolling, 'Arrival ' + id)
    if (isPlanet(id)) verify(view.worlds.bodies.get(id)?.frame.visible, 'Texture ' + id)
    await snapshot(String(id))
  }
  async function visit(name: string, id: Target, quick = false) {
    $('search').click()
    const input = $('query') as HTMLInputElement
    input.value = name
    input.dispatchEvent(new Event('input'))
    click('#results [data-id="' + id + '"]')
    click('#fly-to')
    if (quick) {
      const deadline = performance.now() + 8000
      while (view.flight.focus !== id && performance.now() < deadline) await frame()
      verify(view.flight.focus === id, 'Navigation ' + id)
      view.focus(id, new Date(clock.read()), true)
      const limit = performance.now() + 4000
      if (isPlanet(id))
        while (!view.worlds.bodies.get(id)?.frame.visible && performance.now() < limit) await frame()
    }
    await arrival(id)
  }
  const report: {
    scene: string
    width: number
    height: number
    fps: number
    avg: number
    p95: number
    objects: number
    rate: number
  }[] = []
  async function benchmark(
    scene: 'monitor' | 'saturn' | 'inner' | 'pleiades' | 'web' | 'dso-m51' | 'monitor-events',
  ) {
    for (const [w, h] of [
      [1920, 1080],
      [3840, 2160],
    ]) {
      const r = view.renderer
      r.setPixelRatio(1)
      r.setSize(w, h, false)
      for (const set of [view.dots, view.distant]) set.material.uniforms.dpr.value = w / innerWidth
      await wait(450)
      const gl = r.getContext()
      verify(gl.drawingBufferWidth === w && gl.drawingBufferHeight === h, 'drawing buffer size')
      if (scene.startsWith('monitor'))
        verify(view.dots.visible && r.info.render.points > 48000, 'batched draw')
      else if (scene === 'pleiades')
        verify(view.sky.count > 1000 && r.info.render.points > view.sky.brightCount, 'Gaia draw')
      else if (scene === 'web') verify(r.info.render.points === 43507, '2MRS draw')
      else if (scene === 'dso-m51')
        verify(view.deep.state === 'ready' && r.info.render.triangles >= 2, 'M51 texture')
      else verify(view.flight.focus === scene && r.info.render.calls > 1, 'Rendered ' + scene)
      const times = []
      let t = await frame()
      for (let i = 0; i < 150; i++) {
        const next = await frame()
        times.push(next - t)
        t = next
      }
      const avg = times.reduce((a, b) => a + b) / times.length
      report.push({
        scene,
        rate: clock.rate,
        width: w,
        height: h,
        fps: 1000 / avg,
        avg,
        p95: times.sort((a, b) => a - b)[142],
        objects: scene.startsWith('monitor')
          ? view.count
          : scene === 'inner'
            ? view.markers.size
            : scene === 'pleiades'
              ? view.sky.count
              : scene === 'web'
                ? view.web.rows.length
                : 1,
      })
    }
    view.resize()
  }
  async function star(id: Target, name: string) {
    const deadline = performance.now() + 6500
    while (view.flight.focus !== id && performance.now() < deadline) await frame()
    verify(view.flight.focus === id, 'Star selection ' + name)
    await wait(1400)
    while (view.sky.stream.loading && performance.now() < deadline) await frame()
    const point = view.sky.project(view.sky.selected!)
    verify(
      point && Math.abs(point.x - innerWidth * 0.576) < 2 && Math.abs(point.y - innerHeight * 0.487) < 2,
      'Stellar camera ' + name + ' ' + JSON.stringify(point),
    )
    verify(point && view.pick(point.x, point.y) === id, 'Pick star ' + name)
    verify(
      view.sky.stream.failed === 0 && view.sky.stream.cached < view.sky.stream.manifest!.tiles.length,
      'Gaia streaming',
    )
    await snapshot(name, {
      stars: view.sky.count,
      cached: view.sky.stream.cached,
      resident: view.sky.stream.resident,
    })
  }
  try {
    await wait(2200)
    await arrival('saturn')
    const [solar, circulars]: Bundle[] = await Promise.all(
      ['noaa', 'gcn'].map((source) => fetch('./events/' + source + '.json').then((r) => r.json())),
    )
    const reports = new Map(
      [...(circulars.previous?.events ?? []), ...circulars.events].map((e) => [e.id, e]),
    )
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
    const panel = $('panel')
    const countEntries = () => document.querySelectorAll('#event-list [data-entry]').length
    verify(
      countEntries() === Math.min(80, solar.events.length + reports.size) &&
        $('event-sources').textContent?.includes('Автономно'),
      'Offline archives',
    )
    await wait(200)
    await snapshot('events')
    await snapshot('layout-compact')
    await wait(350)
    verify(innerWidth === 890 && innerHeight === 600, 'Minimum window size')
    for (const id of ['events', 'modes', 'utilities', 'event-chart', 'event-sources', 'event-tools']) {
      const el = $(id)
      verify(el.scrollWidth <= el.clientWidth + 1, 'Event panel width ' + id)
    }
    const rect = (id: string) => $(id).getBoundingClientRect()
    verify(
      rect('modes').left >= rect('events').right && rect('utilities').left >= rect('modes').right,
      'No header collisions',
    )
    await snapshot('events-compact')
    await snapshot('layout-restore')
    await wait(350)
    click('[data-filter="1"]')
    verify(countEntries() === Math.min(80, solar.events.length), 'NOAA filter')
    const days = document.querySelectorAll<HTMLButtonElement>('[data-day]')
    verify(days.length === 7, 'Activity histogram')
    const activeDay = Array.from(days).find(
      (d) => d.title.includes('Вспышки ') && !d.title.includes('Вспышки 0'),
    )!
    if (activeDay) {
      activeDay.click()
      verify(countEntries() > 0 && countEntries() <= solar.events.length, 'UTC day filter')
    }
    await wait(140)
    await snapshot('flares')
    if (activeDay) click('#reset-day')
    click('[data-filter="2"]')
    verify(countEntries() === reports.size, 'GCN filter')
    click('[data-section="2"]')
    click('[data-filter="1"]')
    const corrected = [...reports.values()].filter((e) => e.status || e.revision)
    verify(countEntries() === corrected.length, 'Published GCN corrections')
    await wait(140)
    await snapshot('history')
    click('[data-section="3"]')
    const pref = () => document.querySelector<HTMLInputElement>('[data-pref=eclipse]')!
    if (!pref().checked) pref().click()
    $('close').click()
    $('events').click()
    click('[data-section="3"]')
    verify(pref().checked, 'Keep eclipse subscription')
    pref().click()
    click('[data-section="1"]')
    function setStart(value: string) {
      const start = $('event-start') as HTMLInputElement
      start.value = value
      start.dispatchEvent(new Event('change'))
    }
    setStart('2090-01-01')
    await wait(140)
    await snapshot('upcoming')
    click('[data-filter="1"]')
    if ($('remind').getAttribute('aria-pressed') !== 'true') click('#remind')
    click('[data-section="3"]')
    verify($('event-detail').querySelector('[data-entry]'), 'Individual reminder')
    await wait(140)
    await snapshot('subscriptions')
    click('#event-detail [data-entry]')
    verify($('remind').getAttribute('aria-pressed') === 'true', 'Locate calendar reminder')
    click('#remind')
    verify($('remind').getAttribute('aria-pressed') === 'false', 'Cancel calendar reminder')
    setStart('2024-04-01')
    click('[data-filter="2"]')
    verify(countEntries() === 1 && !$('remind'), 'Eclipse in the past')
    await wait(150)
    await snapshot('calendar')
    click('#event-go')
    verify(
      panel.hidden && !clock.playing && Math.abs(clock.read() - Date.parse('2024-04-08T18:17Z')) < 60000,
      'Eclipse clock',
    )
    await arrival('earth')
    await snapshot('eclipse')
    verify(view.flight.focus === 'earth' && !view.flight.rolling, 'Eclipse camera')
    $('events').click()
    click('[data-section="1"]')
    setStart('2024-04-14')
    click('[data-filter="1"]')
    click('#event-go')
    await arrival('moon')
    verify(
      view.flight.focus === 'moon' &&
        view.flight.eye.clone().sub(view.moon).normalize().dot(view.moon.clone().normalize()) < -0.999,
      'Earth-facing lunar phase',
    )
    await snapshot('quarter')
    clock.reset()
    $('atlas').click()
    click('[data-tab="0"]')
    click('[data-visit=saturn]')
    click('#fly-to')
    await arrival('saturn')
    $('deep').click()
    await wait(350)
    verify(view.deep.fields.size === 21 && view.deep.objects.length === 12166, 'Deep sky catalog')
    await snapshot('deep')
    const preview = $('deep-preview')
    const filter = $('filter-deep') as HTMLInputElement
    filter.value = 'NGC 5139'
    filter.dispatchEvent(new Event('input'))
    verify(preview.querySelector('[data-object="dso-ngc5139"]'), 'Search galaxy and cluster catalog')
    click('[data-category="0"]')
    click('#deep-rows [data-object="dso-m51"]')
    await wait(2100)
    verify(
      view.flight.focus === 'dso-m51' && view.deep.state === 'ready' && !$('image-credit').hidden,
      'M51 pointing',
    )
    await snapshot('whirlpool')
    await benchmark('dso-m51')
    click('#jump [data-id="dso-m42"]')
    await wait(1950)
    await snapshot('orion')
    for (const f of view.deep.fields.values()) {
      const img = new Image()
      img.src = './deep/fields/' + f.file
      await img.decode()
      verify(img.naturalWidth >= 1000, 'Field ' + f.file)
    }
    $('hide').click()
    await wait(400)
    verify(
      getComputedStyle($('image-credit')).visibility === 'visible' &&
        $('image-credit').textContent?.includes(view.deep.fields.get('dso-m42')!.credit),
      'Attribution stays visible',
    )
    $('show').click()
    click('#jump [data-id="dso-m13"]')
    await wait(100)
    click('#jump [data-id="dso-m31"]')
    await wait(2000)
    verify(view.deep.state === 'ready' && view.deep.field?.id === 'dso-m31', 'Latest plate wins')
    await snapshot('andromeda')
    $('layers').click()
    click('[data-key=images]')
    $('close').click()
    await wait(200)
    verify(!view.deep.gpuBytes && view.deep.state === 'off', 'Release plate')
    const m31 = view.deep.spots.find((s) => s.o.id === 'dso-m31')!
    verify(m31 && view.pick(m31.x, m31.y) === 'dso-m31', 'Pick Andromeda')
    $('camera').click()
    $('save').click()
    await snapshot('chart')
    $('photo').click()
    verify(view.layer.images, 'Enable plate with image control')
    $('search').click()
    const deepQuery = $('query') as HTMLInputElement
    deepQuery.value = 'М87*'
    deepQuery.dispatchEvent(new Event('input'))
    deepQuery.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await wait(1500)
    verify(
      view.flight.focus === 'dso-m87star' &&
        !$('archive').hidden &&
        $('archive').querySelector('img')!.naturalWidth > 0,
      'EHT archive',
    )
    await snapshot('m87star')
    $('photo').click()
    verify($('archive').hidden, 'Locate M87*')
    $('camera').click()
    $('restore').click()
    await wait(350)
    verify(view.flight.focus === 'dso-m31' && !view.layer.images, 'Restore chart pose')
    $('photo').click()
    $('deep').click()
    await frame()
    click('[data-category="4"]')
    click('#deep-rows [data-object="dso-vela"]')
    await wait(1200)
    await $('archive').querySelector('img')!.decode()
    verify(view.flight.focus === 'dso-vela' && !$('archive').hidden, 'Chandra view')
    await snapshot('vela')
    $('search').click()
    const m45 = $('query') as HTMLInputElement
    m45.value = 'M 45'
    m45.dispatchEvent(new Event('input'))
    m45.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await wait(1800)
    const cluster = view.deep.spots.find((s) => s.o.id === 'dso-m45')
    verify(
      cluster && view.pick(cluster.x, cluster.y) === 'dso-m45',
      'Pick the selected cluster instead of Alcyone',
    )
    click('#jump [data-id="web"]')
    const until = performance.now() + 8000
    while (view.flight.focus !== 'web' && performance.now() < until) await frame()
    await arrival('web')
    await wait(600)
    await snapshot('web')
    await benchmark('web')
    const gal = view.web.rows.find((g) => {
      const point = view.web.project(view.web.at(`web-${g.id}`)!, view.flight.camera)
      return (
        point &&
        point.x > innerWidth * 0.4 &&
        point.x < innerWidth * 0.7 &&
        point.y > innerHeight * 0.25 &&
        point.y < innerHeight * 0.75
      )
    })!
    const key = `web-${gal.id}` as const
    const pos = view.web.project(view.web.at(key)!, view.flight.camera)!
    verify(view.pick(pos.x, pos.y) === key, 'Pick 2MRS')
    $('search').click()
    const webQuery = $('query') as HTMLInputElement
    webQuery.value = '2MRS ' + gal.id
    webQuery.dispatchEvent(new Event('input'))
    webQuery.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await wait(3000)
    verify(isMap(view.flight.focus) && view.flight.focus === key, 'Find 2MRS galaxy')
    $('details').click()
    await wait(150)
    await snapshot('galaxy')
    $('atlas').click()
    click('[data-visit=saturn]')
    click('#fly-to')
    await arrival('saturn')
    $('sky').click()
    await star(alcyone, 'pleiades')
    verify(!view.deep.spots.find((s) => s.o.id === 'dso-m45'), 'Avoid an overlapping M45 chart marker')
    const dense = view.sky.count
    await benchmark('pleiades')
    view.flight.spin(48, 24)
    $('plus').click()
    await wait(800)
    const dragged = view.sky.project(view.sky.selected!)
    verify(
      dragged &&
        dragged.x > innerWidth * 0.576 + 40 &&
        dragged.y > innerHeight * 0.487 + 20 &&
        view.flight.camera.fov < 2,
      'Drag and zoom the sky',
    )
    $('recenter').click()
    await wait(800)
    const centered = view.sky.project(view.sky.selected!)
    verify(
      centered && Math.abs(centered.x - innerWidth * 0.576) < 2 && view.flight.camera.fov < 2,
      'Recenter without resetting field',
    )
    $('layers').click()
    click('[data-key=gaia]')
    await frame()
    verify(!view.sky.count && !view.sky.stream.visible.size, 'Gaia off')
    click('[data-key=gaia]')
    const limit = $('limit-g') as HTMLSelectElement
    limit.value = '9'
    limit.dispatchEvent(new Event('change'))
    await wait(250)
    verify(view.sky.count < dense && view.sky.limit === 9, 'Gaia limiting magnitude')
    limit.value = '0'
    limit.dispatchEvent(new Event('change'))
    $('close').click()
    click('#jump [data-id="' + proxima + '"]')
    await star(proxima, 'proxima')
    $('details').click()
    await wait(160)
    verify($('readout').textContent?.includes(proxima.slice(5)), 'Gaia ID precision')
    await snapshot('gaia-info')
    $('search').click()
    const gaiaQuery = $('query') as HTMLInputElement
    gaiaQuery.value = 'Gaia DR3 ' + barnard.slice(5)
    gaiaQuery.dispatchEvent(new Event('input'))
    gaiaQuery.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await star(barnard, 'barnard')
    clock.seek(Date.parse('2100-01-01T11:57:50Z'))
    await star(barnard, 'barnard-future')
    verify($('facts').textContent?.includes('4,98247'), 'Barnard declination in 2100')
    clock.reset()
    $('search').click()
    const source = $('query') as HTMLInputElement
    source.value = '5053399803976245760'
    source.dispatchEvent(new Event('input'))
    source.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await star('gaia-5053399803976245760', 'gaia-faint')
    verify($('extra').textContent?.includes('Вне порога G'), 'Selected star below G cut')
    $('favorite').click()
    $('search').click()
    verify($('results').querySelector('[data-id="gaia-5053399803976245760"]'), 'Gaia bookmark')
    $('close').click()
    $('favorite').click()
    $('sky').click()
    await arrival('saturn')
    await benchmark('saturn')
    verify(view.worlds.bodies.get('saturn')?.ring?.visible, 'Saturn rings')
    $('layers').click()
    click('[data-key=rings]')
    await frame()
    verify(!view.worlds.bodies.get('saturn')?.ring?.visible, 'Disable Saturn rings')
    click('[data-key=rings]')
    $('close').click()
    clock.seek(Date.parse('2026-12-19T10:06:35Z'))
    $('atlas').click()
    await wait(200)
    await snapshot('atlas')
    click('[data-visit=system]')
    await arrival('system')
    $('atlas').click()
    click('[data-visit=inner]')
    await arrival('inner')
    for (const id of ['earth', 'mercury', 'venus', 'mars'] as const) {
      const spot = view.project(view.at(id, new Date(clock.read()))!)
      verify(spot && view.pick(spot.x, spot.y) === id, 'Pick on inner map ' + id)
    }
    $('speed').click()
    click('[data-rate="604800"]')
    await benchmark('inner')
    const initial = clock.read()
    click('#jump [data-id=mars]')
    click('#fly-to')
    await arrival('mars')
    verify(clock.read() - initial > 14 * 86400000, '7 days per second')
    clock.speed(1)
    clock.seek(Date.parse('2026-12-19T10:06:35Z'))
    click('#jump [data-id=jupiter]')
    click('#fly-to')
    await arrival('jupiter')
    $('overview').click()
    await arrival('jovian')
    for (const id of ['jupiter', 'io', 'europa', 'ganymede', 'callisto']) {
      const marker = document.querySelector<HTMLElement>('#markers [data-target="' + id + '"]')
      verify(marker && !marker.hidden, 'Jovian labels ' + id)
    }
    click('#jump [data-id=europa]')
    click('#fly-to')
    await arrival('europa')
    for (const id of ['mercury', 'venus', 'uranus', 'neptune', 'io', 'ganymede', 'callisto'] as const)
      await visit(id, id, true)
    clock.seek(Date.parse('2026-12-19T10:06:35Z'), true)
    await visit('Voyager', 'voyager1')
    $('overview').click()
    await arrival('reach')
    await visit('New Horizons', 'newhorizons', true)
    $('atlas').click()
    click('[data-tab="2"]')
    await wait(160)
    await snapshot('asteroids')
    click('[data-visit=minor]')
    await arrival('minor')
    await visit('Веста', 'vesta', true)
    $('layers').click()
    click('[data-key=labels]')
    $('close').click()
    await wait(180)
    const spot = view.project(view.at('vesta', new Date(clock.read()))!)
    verify(spot && view.pick(spot.x, spot.y) === 'vesta', 'Pick Vesta without labels')
    await snapshot('unlabeled')
    $('layers').click()
    click('[data-key=labels]')
    $('close').click()
    await visit('67P', 'churyumov')
    clock.seek(Date.parse('2039-01-01T00:00:00Z'))
    await wait(240)
    verify($('coverage') && !view.worlds.probes.size, 'Coverage boundary')
    $('coverage').click()
    await wait(250)
    verify(view.worlds.probes.has('churyumov') && view.flight.focus === 'churyumov', 'Coverage recovery')
    clock.seek(Date.parse('2026-12-19T10:06:35Z'), true)
    await visit('Земля', 'earth')
    await snapshot('earth', {
      starCount: view.sky.brightCount,
      assets: view.assets.loaded,
      catalog: repo.current?.satellites.length,
    })
    verify(view.assets.loaded === 5 && view.sky.brightCount > 20000, 'assets')
    verify(view.satellites.has(25544), 'ISS')
    $('search').click()
    const input = $('query') as HTMLInputElement
    input.value = '25544'
    input.dispatchEvent(new Event('input'))
    const iss = $('results').querySelector('button')!
    verify(iss.dataset.id === '25544', 'NORAD search')
    iss.click()
    click('#fly-to')
    await wait(2000)
    await snapshot('iss', { target: view.flight.focus })
    verify(view.flight.focus === 25544, 'ISS tracking')
    $('approach').click()
    await wait(2300)
    await snapshot('station', { model: view.station.state })
    verify(view.station.group.visible, 'ISS 3D')
    $('play').click()
    verify(!clock.playing, 'pause')
    $('next').click()
    $('now').click()
    verify(clock.live, 'now')
    if (!view.at(25544, new Date())) clock.seek(Date.parse('2026-12-19T10:06:35Z'), true)
    document.querySelector<HTMLElement>('[data-mode=monitor]')!.click()
    click('#jump [data-id=earth]')
    click('#fly-to')
    await arrival('earth')
    await snapshot('monitor-events')
    $('diagnostics').click()
    await wait(1300)
    await snapshot('monitor', { points: view.count })
    verify(view.count >= 20000, 'catalog worker')
    $('close').click()
    await benchmark('monitor')
    click('#event-summary')
    verify(panel.dataset.for === 'events', 'Event feed from monitoring mode')
    await wait(240)
    await snapshot('events-monitor')
    await benchmark('monitor-events')
    $('close').click()
    document.querySelector<HTMLElement>('[data-mode=cinema]')!.click()
    await wait(900)
    await snapshot('cinema')
    document.querySelector<HTMLElement>('[data-mode=science]')!.click()
    document.querySelector<HTMLElement>('[data-id=moon]')!.click()
    click('#fly-to')
    await arrival('moon')
    verify(view.flight.focus === 'moon', 'Moon')
    document.querySelector<HTMLElement>('#jump [data-id=sun]')!.click()
    click('#fly-to')
    await arrival('sun')
    const { checkNavigation } = await import('./navigation-qa')
    const navigation = await checkNavigation(view, clock)
    await snapshot('complete', { benchmarks: report, navigation })
  } catch (e) {
    await snapshot('failed', String(e))
  }
}
