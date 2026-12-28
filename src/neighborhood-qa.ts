import { Vector3 } from 'three'
import { proxima } from './astro/star-names'
import { trappist } from './astro/exoplanets'
import { GALACTIC_TO_LOCAL, SUN_RADIUS_PC } from './astro/galactic-frame'
import { PC } from './render/nearby-points'
import { galaxyRange, type SpatialAtlas } from './render/spatial'
import type { Observatory } from './render/scene'

const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))

function verify(condition: unknown, detail: string) {
  if (!condition) throw Error('Neighborhood · ' + detail)
}

function click(id: string) {
  const button = document.querySelector<HTMLElement>('#' + id)!
  verify(button, 'Missing control ' + id)
  const box = button.getBoundingClientRect()
  const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
  verify(button.contains(hit) && !button.matches(':disabled'), 'Unreachable control ' + id)
  button.click()
}

// Exercise the live controls. Screenshot capture and initial asset decoding
// stay outside the measured frame intervals.
export async function checkNeighborhood(view: Observatory, atlas: SpatialAtlas) {
  const snapshot = window.orbit!.check
  const pilot = document.getElementById('pilot')!
  const flight = view.flight
  // This route measures continuous motion even on a reduced-motion desktop.
  flight.reducedMotion = false
  if (document.documentElement.lang === 'en') click('pilot-language')
  const wheel = (count: number) => {
    for (let i = 0; i < Math.abs(count); i++)
      view.renderer.domElement.dispatchEvent(
        new WheelEvent('wheel', { deltaY: 200 * Math.sign(count), cancelable: true, bubbles: true }),
      )
  }
  async function measure(name: string, start: () => void, done: () => boolean) {
    const times: number[] = []
    const begin = await frame()
    let last = begin,
      slowestAtKm = 0,
      maxMs = 0
    start()
    do {
      const now = await frame()
      verify(now - begin < 15000, 'Timed out during ' + name + ' at ' + flight.distance + ' km')
      verify(
        flight.distance > 0 &&
          Number.isFinite(flight.distance + flight.eye.length()) &&
          Math.abs(flight.camera.quaternion.lengthSq() - 1) < 1e-6,
        'Invalid camera pose during ' + name,
      )
      if (now - last > maxMs) {
        maxMs = now - last
        slowestAtKm = flight.distance
      }
      times.push(now - last)
      last = now
    } while (!done())
    times.sort((a, b) => a - b)
    await frame()
    await snapshot('neighborhood-' + name)
    return {
      km: flight.distance,
      frames: times.length,
      p95ms: times[Math.floor(times.length * 0.95)],
      maxMs,
      slowestAtKm,
    }
  }

  const settled = () => pilot.dataset.moving === 'false'
  const deadline = performance.now() + 15000
  while (view.assets.loaded !== 5 || !settled() || pilot.dataset.anchor !== 'earth') {
    verify(performance.now() < deadline, 'Earth and bundled maps unavailable')
    await frame()
  }
  await new Promise((resolve) => setTimeout(resolve, 600))
  await snapshot('neighborhood-earth')
  const homeKm = flight.distance
  wheel(4)
  await frame()
  await frame()
  const turn = flight.distance
  wheel(-1)
  await frame()
  await frame()
  verify(turn > homeKm && flight.distance < turn, 'Wheel reversal did not cancel pending zoom')

  const moon = await measure(
    'moon',
    () => wheel(Math.round(Math.log(1.8e6 / flight.distance) / 0.9)),
    () => settled() && flight.distance > 8e5,
  )
  const solar = await measure(
    'solar',
    () => wheel(Math.round(Math.log(2e10 / flight.distance) / 0.9)),
    () => settled() && flight.distance > 1e9,
  )
  const stars = await measure(
    'stars',
    () => wheel(Math.round(Math.log((28 * PC) / flight.distance) / 0.9)),
    () => settled() && flight.distance > 1e14,
  )
  const target = atlas.position(proxima)
  const projected = target.clone().sub(flight.eye).project(flight.camera)
  const picked = atlas.pick(((projected.x + 1) * innerWidth) / 2, ((1 - projected.y) * innerHeight) / 2)
  verify(picked === proxima, 'Picking at the projected position of Proxima')
  const before = flight.pose()
  click('pilot-search')
  click('pilot-results [data-id="' + trappist + '"]')
  await frame()
  verify(
    JSON.stringify(flight.pose()) === JSON.stringify(before),
    'First system selection moved the camera',
  )
  click('pilot-labels [data-target="' + proxima + '"]')
  await frame()
  await frame()
  verify(JSON.stringify(flight.pose()) === JSON.stringify(before), 'Changing systems moved the camera')
  await new Promise((resolve) => setTimeout(resolve, 800))
  await snapshot('neighborhood-selection')
  click('pilot-details')
  const arrival = await measure(
    'proxima',
    () => click('pilot-explore'),
    () => settled() && pilot.dataset.anchor === 'proxima',
  )
  verify(flight.eye.length() > 3e13 && flight.eye.length() < 5e13, 'Expected Proxima neighborhood')
  const distancePc = flight.center.distanceTo(view.sun) / PC
  verify(Math.abs(distancePc - 1000 / 768.06654) < 1e-6, 'Target position relative to the Sun')
  verify(
    Math.abs(flight.eye.distanceTo(target) - flight.distance) < 0.1,
    'Subtraction precision near target',
  )
  verify(
    [...document.querySelectorAll('#pilot-labels button:not([hidden]) span')].some(
      (s) => s.textContent === 'Солнце',
    ),
    'Missing Sun landmark',
  )
  // Compare the actual vertex offsets at Proxima to the directions
  // from the Sun. Alpha Cen should move more than any 18 pc source.
  const shift = (id: string) => {
    const i = atlas.cloud.stars.findIndex((s) => s.id === id)
    const direction = new Vector3().fromBufferAttribute(
      atlas.cloud.points.geometry.attributes.position,
      i,
    )
    return direction.angleTo(atlas.cloud.stars[i].local.clone().applyQuaternion(flight.inertial))
  }
  const nearShift = shift('hyg-71456')
  const farShift = shift(atlas.cloud.stars.find((s) => s.local.length() > 18 * PC)!.id)
  verify(nearShift > farShift && nearShift > 0.1, 'Missing parallax in the stellar point cloud')
  const spot = view.project(atlas.position('proxima-b'), true)
  verify(spot && atlas.pick(spot.x, spot.y) === 'proxima-b', 'Projected planet cannot be selected')
  click('pilot-labels [data-target="proxima-b"]')
  await frame()
  const planet = await measure(
    'planet',
    () => click('pilot-explore'),
    () => settled() && atlas.anchor === 'proxima-b',
  )
  verify(flight.center.distanceTo(atlas.position('proxima-b')) < 0.1, 'Planet pivot lost precision')
  click('pilot-language')
  click('pilot-back')
  await frame()
  verify(
    document.querySelector('#pilot-comparisons h3')?.textContent === 'Compared with Earth' &&
      flight.distance === arrival.km,
    'Back lost the planet comparison',
  )
  click('pilot-back')
  await frame()
  const restored = flight.pose()
  verify(
    restored.lon === before.lon &&
      restored.lat === before.lat &&
      restored.tilt === before.tilt &&
      restored.distance === before.distance &&
      document.getElementById('pilot-name')!.textContent === 'Proxima Centauri' &&
      !document.getElementById('pilot-data')!.hidden,
    'Back lost camera, selection or data after language switch',
  )
  click('pilot-language')
  click('pilot-clear')
  wheel(-1)
  const replayLimit = performance.now() + 15000
  while (atlas.anchor !== proxima || !settled()) {
    verify(performance.now() < replayLimit, 'Zoom lost the collapsed selection')
    await frame()
  }
  const home = await measure(
    'home',
    () => click('pilot-home'),
    () => settled() && pilot.dataset.anchor === 'earth' && flight.eye.length() < 1e5,
  )
  verify(Math.abs(home.km - homeKm) < 0.01, 'Changed home distance')
  const pixels = [view.renderer.domElement.width, view.renderer.domElement.height]
  const galaxy = await measure(
    'galaxy',
    () => wheel(44),
    () => settled() && flight.distance === galaxyRange,
  )
  verify(
    atlas.galaxy.fade === 1 && Math.abs(flight.center.distanceTo(view.sun) / PC - SUN_RADIUS_PC) < 1e-6,
    'Galaxy alignment',
  )
  verify(!atlas.pick(innerWidth / 2, innerHeight / 2), 'A synthetic light was selectable')
  const north = () =>
    new Vector3(0, 0, 1).applyQuaternion(GALACTIC_TO_LOCAL).applyQuaternion(flight.inertial)
  const inclination = () => flight.eye.clone().sub(flight.center).angleTo(north())
  const edge = await measure(
    'edge',
    () => click('pilot-edge'),
    () => Math.abs(inclination() - Math.PI / 2) < 0.00001,
  )
  const top = await measure(
    'top',
    () => click('pilot-top'),
    () => inclination() < 0.00001,
  )
  const sun = view.project(view.sun, true)!
  verify(sun && typeof atlas.pick(sun.x, sun.y) === 'object', 'Sun region unavailable')
  const groups = await measure(
    'groups',
    () => wheel(-6),
    () => settled() && flight.distance < 400 * PC,
  )
  const group = atlas.cloud.groups.find((g) => view.project(g.world, true))
  const mark = group && view.project(group.world, true)
  const region = mark && atlas.pick(mark.x, mark.y)
  verify(
    typeof region === 'object' && region.id === group?.id,
    'Missing group at the projected position',
  )
  click('pilot-search')
  const query = document.getElementById('pilot-query') as HTMLInputElement
  query.value = 'Канопус'
  query.dispatchEvent(new Event('input'))
  click('pilot-results [data-id="hyg-30365"]')
  const outward = await measure(
    'outward',
    () => wheel(8),
    () => settled() && flight.distance === galaxyRange,
  )
  verify(
    document.querySelector('#pilot-labels [data-target="hyg-30365"][aria-pressed="true"]') &&
      document.querySelector('#pilot-labels [data-target="sun"]'),
    'Lost Sun or selected source',
  )
  const outerStar = await measure(
    'canopus',
    () => wheel(-1),
    () => settled() && atlas.anchor === 'hyg-30365',
  )
  verify(
    flight.center.distanceTo(atlas.position('hyg-30365')) < 1 &&
      flight.center.distanceTo(view.sun) > 20 * PC,
    'Outer catalog arrival',
  )
  click('pilot-back')
  await frame()
  verify(flight.distance === galaxyRange, 'Lost galactic framing on back')
  const reverse = await measure(
    'reverse',
    () => click('pilot-home'),
    () => settled() && flight.eye.length() < 1e5,
  )
  verify(Math.abs(flight.distance - homeKm) < 0.01, 'Changed home distance after Galaxy')
  click('pilot-stars')
  await frame()
  await frame()
  click('pilot-pause')
  const pausedAt = flight.distance
  await frame()
  await frame()
  verify(pausedAt === flight.distance, 'Pause failed')
  wheel(-1)
  await frame()
  verify(flight.distance < pausedAt, 'Failed to reverse a paused route')
  click('pilot-search')
  const input = document.getElementById('pilot-query') as HTMLInputElement
  input.value = 'Proxima'
  input.dispatchEvent(new Event('input'))
  click('pilot-results [data-id="' + proxima + '"]')
  await new Promise((resolve) => setTimeout(resolve, 500))
  await snapshot('layout-compact')
  const resizeLimit = performance.now() + 6000
  while (innerWidth !== 890 || innerHeight !== 600) {
    verify(performance.now() < resizeLimit, 'Minimum window unavailable')
    await frame()
  }
  await new Promise((resolve) => setTimeout(resolve, 450))
  await snapshot('neighborhood-compact')
  return {
    moon,
    solar,
    stars,
    arrival,
    planet,
    home,
    galaxy,
    edge,
    top,
    groups,
    outward,
    outerStar,
    reverse,
    distancePc,
    angularShiftRad: { near: nearShift, far: farShift },
    sources: atlas.nearby.size,
    pixels,
  }
}
