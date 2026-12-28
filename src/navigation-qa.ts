import { Vector3 } from 'three'
import type { Target } from './engine/destinations'
import type { Observatory } from './render/scene'
import { byId as $ } from './ui/layout'
import { km, label } from './ui/readouts'
import type { Timeline } from './ui/time'

const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
function verify(ok: unknown, message: string) {
  if (!ok) throw Error('Navigation · ' + message)
}

async function until(test: (stamp: number) => boolean, message: string, timeout = 8000) {
  const end = performance.now() + timeout
  do {
    if (test(await frame())) return
  } while (performance.now() < end)
  throw Error('Navigation timeout · ' + message)
}

function visible(selector: string) {
  const el = document.querySelector<HTMLElement>(selector)
  return !!el?.getClientRects().length && getComputedStyle(el).visibility === 'visible'
}
function click(selector: string) {
  verify(visible(selector), 'Missing button ' + selector)
  document.querySelector<HTMLElement>(selector)!.click()
}
function select(id: string, value: string) {
  const field = $(id) as HTMLSelectElement
  field.value = value
  verify(field.value === value, 'Missing option ' + id + ' ' + value)
  field.dispatchEvent(new Event('change', { bubbles: true }))
}
function reachable(id: string) {
  const el = $(id)
  const r = el.getBoundingClientRect()
  verify(
    r.left >= 0 &&
      r.right <= innerWidth &&
      r.top >= 0 &&
      r.bottom <= innerHeight &&
      el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)),
    'Control outside window or covered · ' + id,
  )
}
const marked = (id: Target | 'observer') => visible('#markers [data-target="' + id + '"]')

async function chooseResult(id: Target, name = String(id)) {
  click('#search')
  const query = $('query') as HTMLInputElement
  query.value = name
  query.dispatchEvent(new Event('input'))
  const result = '#results [data-id="' + id + '"]'
  await until(() => visible(result), 'Search ' + id)
  click(result)
}

// Use the original release's paused clock and initial camera pose for a
// direct comparison with docs/navigation-baseline.md.
export async function checkNavigation(view: Observatory, clock: Timeline) {
  const snapshot = window.orbit!.check
  const epoch = Date.parse('2026-12-19T10:06:35Z')
  const date = () => new Date(clock.read())
  const at = (id: Target) => view.at(id, date())!
  async function settled(id: Target) {
    verify(view.flight.focus === id, 'Expected destination ' + id + ', got ' + view.flight.focus)
    await until(() => view.flight.focus === id && !view.flight.rolling, 'Arrival at ' + id, 12000)
    // The following frame resumes the original observer after a map return.
    await frame()
  }
  const pose = () => ({
    eye: view.flight.eye.clone(),
    q: view.flight.camera.quaternion.clone(),
    fov: view.flight.camera.fov,
  })
  const checkPose = (p: ReturnType<typeof pose>, message: string) => {
    const f = view.flight
    verify(
      p.eye.distanceTo(f.eye) < 1e-5 &&
        p.q.angleTo(f.camera.quaternion) < 1e-6 &&
        p.fov === f.camera.fov,
      message,
    )
  }
  async function search(id: Target) {
    const before = pose()
    await chooseResult(id)
    await until(() => $('name').textContent === label(view, id) && visible('#fly-to'), 'Select ' + id)
    checkPose(before, 'Search moved the camera to ' + id)
  }
  async function measure(a: Target, b: Target) {
    if (!($('ruler') as HTMLDetailsElement).open) click('#ruler > summary')
    select('measure-a', String(a))
    select('measure-b', String(b))
    const distance = at(a).distanceTo(at(b))
    await until(
      () => $('between').textContent!.includes(km(distance)),
      'Center distance ' + a + ' / ' + b,
    )
    // Let Electron present the verified ruler before capturing the window.
    await frame()
    await frame()
    return distance
  }

  clock.speed(1)
  clock.seek(epoch)
  view.flight.reducedMotion = false
  await until(
    () => view.assets.loaded === 5 && view.satellites.has(25544) && !view.flight.rolling,
    'Bundled scene and satellite catalog',
    15000,
  )
  await search(25544)
  click('#fly-to')
  await until(() => visible('#tempo'), 'In-flight controls')
  select('tempo', '2')
  verify(view.flight.tempo === 2, 'Camera tempo')
  await settled(25544)
  await until(() => visible('#approach'), 'ISS approach control')
  click('#approach')
  await until(
    () => view.station.group.visible && Math.abs(view.flight.distance - 0.285) < 1e-6,
    'ISS close view',
  )

  // Exercise the same wheel handler as a physical trackpad. One burst in
  // each direction spans the station, Moon, inner planets and outer planets.
  const station = pose()
  const wheel = async (direction: 1 | -1) => {
    const f = view.flight
    const times: number[] = []
    let tick = await frame()
    let previous = f.distance
    const goal = previous * Math.exp(direction * 46 * 0.55)
    for (let i = 0; i < 46; i++)
      view.renderer.domElement.dispatchEvent(
        new WheelEvent('wheel', { deltaY: 220 * direction, cancelable: true }),
      )
    await until(
      (now) => {
        verify(
          f.focus === 25544 && !f.rolling && (f.distance - previous) * direction >= 0,
          'Zoom direction',
        )
        verify(station.q.angleTo(f.camera.quaternion) < 1e-4, 'Zoom changed the view direction')
        previous = f.distance
        times.push(now - tick)
        tick = now
        return Math.abs(f.distance / goal - 1) < 1e-5
      },
      'Wheel zoom to ' + goal + ' km',
      12000,
    )
    times.sort((a, b) => a - b)
    return {
      frames: times.length,
      p95ms: times[Math.floor(times.length * 0.95)],
      maxMs: times.at(-1),
      km: f.distance,
    }
  }
  const outward = await wheel(1)
  await snapshot('navigation-solar', outward)
  const inward = await wheel(-1)
  verify(view.station.group.visible && view.flight.eye.distanceTo(station.eye) < 0.0001, 'Return to ISS')
  await snapshot('navigation-station', inward)

  await search('moon')
  click('#fly-to')
  await until(() => view.flight.rolling && view.flight.progress >= 0.45, 'ISS to Moon')
  verify(marked(25544) && marked('moon'), 'ISS and Moon landmarks in flight')
  await snapshot('navigation-iss-moon')
  await settled('moon')
  const lunar = pose()
  click('#where')
  await settled('lunar')
  verify(marked('observer') && marked('earth') && marked('moon'), 'Earth–Moon overview')
  const moonKm = await measure('earth', 'moon')
  verify(Math.round(moonKm) === 376587, 'Earth–Moon distance at the baseline UTC')
  await snapshot('navigation-lunar', { moonKm })
  click('#map-top')
  await until(() => Math.abs(view.flight.pose().lat - Math.PI / 2) < 0.001, 'Top-down overview')
  click('#map-side')
  await until(() => Math.abs(view.flight.pose().lat) < 0.001, 'Edge-on overview')
  click('#exit-map')
  await settled('moon')
  checkPose(lunar, 'Return from lunar overview')

  // Exercise migration through the real saved-view menu, keeping the QA
  // profile intact even when another scenario has already saved a view.
  const previous = localStorage.getItem('pose')
  const legacy = {
    id: 'earth',
    lon: -0.6579469942111276,
    lat: 0.3,
    tilt: -0.79,
    distance: 25996.54586621785,
    fov: 38,
    archive: false,
    images: true,
  }
  try {
    localStorage.setItem('pose', JSON.stringify(legacy))
    click('#camera')
    click('#restore')
    await settled('earth')
    verify(
      view.flight.eye.distanceTo(new Vector3(19651.031479, 7682.504607, 15186.720572)) < 1e-4 &&
        Math.abs(view.flight.pose().tilt - legacy.tilt) < 1e-6 &&
        view.flight.camera.fov === legacy.fov,
      'Load Earth pose saved by 0.5.1',
    )
  } finally {
    if (previous === null) localStorage.removeItem('pose')
    else localStorage.setItem('pose', previous)
  }
  const earth = pose()
  const shift = view.flight.camera.projectionMatrix.elements[8]
  click('#hide')
  await frame()
  await frame()
  verify(
    view.hidden && Math.abs(shift - view.flight.camera.projectionMatrix.elements[8]) < 1e-6,
    'Hide retained the lens shift',
  )
  checkPose(earth, 'Hide moved the observer')
  click('#show')
  await frame()
  await search('europa')
  const range = earth.eye.distanceTo(at('europa'))
  click('#overview')
  await settled('system')
  await until(() => $('observer-distance').textContent!.includes(km(range)), 'Original camera to Europa')
  verify(
    $('observer-place').textContent!.includes('Земля') && marked('observer') && marked('europa'),
    'Earth observer and Europa target on the same scale',
  )
  await snapshot('navigation-system', { range })
  await snapshot('layout-compact')
  await until(() => innerWidth === 890 && innerHeight === 600, 'Minimum window')
  await frame()
  if (!($('ruler') as HTMLDetailsElement).open) click('#ruler > summary')
  await snapshot('navigation-compact')
  for (const id of ['exit-map', 'measure-a', 'measure-b', 'look-at', 'fly-to']) reachable(id)
  await snapshot('layout-restore')
  await until(() => innerWidth === 1380 && innerHeight === 850, 'Restore window')
  click('#hierarchy [data-body=jupiter]')
  await settled('jovian')
  verify(marked('jupiter') && marked('io') && marked('europa') && marked('ganymede'), 'Jovian landmarks')
  const europaKm = await measure('jupiter', 'europa')
  verify(Math.round(europaKm) === 675847, 'Jupiter–Europa distance at the baseline UTC')
  await snapshot('navigation-jovian', { europaKm })
  click('#exit-map')
  await settled('earth')
  checkPose(earth, 'Overview changed the original Earth camera')
  verify($('name').textContent === 'Европа', 'Overview lost the selected destination')
  click('#look-at')
  const ray = at('europa').clone().sub(earth.eye).normalize()
  await until(
    () => view.flight.camera.getWorldDirection(new Vector3()).angleTo(ray) < 0.0001,
    'Look at Europa',
  )
  verify(view.flight.eye.distanceTo(earth.eye) < 1e-5, 'Look changed the observer position')
  click('#nav-back')
  await settled('earth')
  checkPose(earth, 'Back on a paused clock')
  await search('europa')
  click('#fly-to')
  await until(() => view.flight.rolling && view.flight.progress >= 0.35, 'Earth to Europa')
  click('#pause-flight')
  const progress = view.flight.progress
  const stopped = pose()
  await until(
    () => $('distance').textContent!.includes(km(stopped.eye.distanceTo(at('europa')))),
    'Paused distance',
  )
  verify(marked('earth') && marked('europa'), 'Departure and destination pointers')
  verify(view.flight.paused && view.flight.eye.distanceTo(stopped.eye) < 1e-5, 'Camera pause')
  await snapshot('navigation-paused')
  verify(clock.read() === epoch && !clock.playing, 'Camera controls moved the paused simulation clock')
  clock.speed(1)
  await until(() => clock.read() > epoch + 100, 'Real-time clock')
  verify(view.flight.progress === progress && view.flight.paused, 'Clock resumed the camera')
  clock.speed(3600)
  click('#pause-flight')
  await settled('europa')
  verify(clock.read() > epoch + 60000 && clock.playing, 'Accelerated time during flight')
  await snapshot('navigation-europa')
  click('#nav-back')
  await settled('earth')
  verify(view.flight.eye.distanceTo(earth.eye) < 1e-5 && clock.playing, 'Back to Earth at a later UTC')
  clock.speed(1)
  clock.seek(Date.parse('2026-06-19T10:06:35Z'))
  await frame()
  await search('europa')
  click('#overview')
  await settled('system')
  const alternateKm = await measure('jupiter', 'europa')
  verify(Math.abs(europaKm - alternateKm) > 1, 'Changed geometry on a second date')
  await snapshot('navigation-alternate', { alternateKm })
  click('#exit-map')
  await settled('earth')
  await checkSkyContext(view, clock)
  return { outward, inward, moonKm, europaKm, alternateKm }
}

export async function checkSkyContext(view: Observatory, clock: Timeline) {
  const snapshot = window.orbit!.check
  if (clock.playing) clock.seek(clock.read())
  await until(() => !view.flight.rolling && view.deep.lookup.has('dso-m42'), 'Paused Solar System view')
  const utc = clock.read()
  const { focus, camera, eye } = view.flight
  const origin = eye.clone()
  const orientation = camera.quaternion.clone()
  const fov = camera.fov
  const selected = $('name').textContent
  const atFov = (degrees: number) => Math.abs(view.flight.camera.fov - degrees) < 1e-5

  async function back() {
    click('#nav-back')
    await until(() => view.flight.focus === focus && !view.flight.rolling, 'Return from the sky')
    verify(
      view.flight.eye.distanceTo(origin) < 1e-5 &&
        view.flight.camera.quaternion.angleTo(orientation) < 1e-6 &&
        atFov(fov) &&
        $('name').textContent === selected &&
        clock.read() === utc,
      'Original solar camera, selection and UTC after leaving the sky',
    )
  }
  function checkLocator() {
    const locator = $('sky-locator') as HTMLCanvasElement
    const ratio = Math.min(3, devicePixelRatio)
    verify(
      visible('#sky-locator') &&
        locator.clientWidth >= 32 &&
        locator.clientHeight >= 32 &&
        locator.width === Math.round(locator.clientWidth * ratio) &&
        locator.height === Math.round(locator.clientHeight * ratio),
      'Sky locator drawing buffer',
    )
    reachable('sky-return')
  }
  async function field(id: 'dso-m42' | 'dso-m31', shot: string) {
    const target = view.deep.lookup.get(id)!
    const registered = view.deep.fields.get(id)!
    const photo = () =>
      view.flight.focus === id &&
      view.deep.field?.id === id &&
      view.deep.state === 'ready' &&
      !visible('#sky-position') &&
      visible('#image-credit') &&
      $('image-credit').textContent!.includes(registered.credit)
    await until(() => photo() && atFov(view.deep.fov(target)), 'Registered field ' + id)
    const angle = view.flight.camera.fov
    const pointing = view.flight.camera.quaternion.clone()
    await snapshot(shot + '-photo', { fov: angle })
    const initialPose = view.flight.pose()
    click('#where')
    await until(
      () => atFov(42) && visible('#sky-position') && visible('#sky-depth'),
      'Wider sky around ' + id,
    )
    checkLocator()
    const position = $('sky-position').innerText
    const depth = $('sky-depth').innerText.replace(/\s/g, '')
    if (id === 'dso-m42') {
      verify(
        position.includes('Орион') && position.includes('Млечн') && depth.includes('1500св.лет'),
        'Orion Nebula in the Milky Way with an estimated distance',
      )
    } else {
      verify(
        position.includes('Андромед') && depth.includes('2,5млнсв.лет'),
        'Andromeda Galaxy with its distance in light-years',
      )
    }
    await snapshot(shot + '-neighborhood', { position, depth })
    if (id === 'dso-m31') {
      await snapshot('layout-compact')
      await until(() => innerWidth === 890 && innerHeight === 600, 'Compact sky view')
      await frame()
      await snapshot('sky-m31-compact')
      checkLocator()
      await snapshot('layout-restore')
      await until(() => innerWidth === 1380 && innerHeight === 850, 'Restore sky view')
    }
    click('#sky-return')
    await until(
      () => photo() && atFov(angle) && pointing.angleTo(view.flight.camera.quaternion) < 1e-4,
      'Return to the same image, pointing and field of view ' + id,
    ).catch(async (e) => {
      await snapshot('sky-return-error', {
        initialPose,
        returned: view.flight.pose(),
        angleError: pointing.angleTo(view.flight.camera.quaternion),
        photo: photo(),
      })
      throw e
    })
    await back()
  }
  await chooseResult('dso-m42', 'M 42')
  await field('dso-m42', 'sky-orion')
  await chooseResult('dso-m42', 'M 42')
  await until(() => visible('#jump [data-id="dso-m31"]'), 'Andromeda shortcut')
  click('#jump [data-id="dso-m31"]')
  await field('dso-m31', 'sky-m31')

  // The EHT reconstruction is an independent image with no calibrated
  // field in the local catalog. Only its direction belongs on the sky.
  await chooseResult('dso-m87star', 'M87*')
  const image = $('archive').querySelector('img')!
  const archived = () =>
    view.flight.focus === 'dso-m87star' &&
    visible('#archive') &&
    image.complete &&
    image.naturalWidth > 0 &&
    $('image-credit').textContent!.includes('EHT')
  await until(archived, 'M87* archive')
  const source = image.currentSrc
  click('#where')
  await until(
    () =>
      !visible('#archive') &&
      visible('#sky-position') &&
      atFov(42) &&
      $('representation').textContent === 'Небо с Земли' &&
      !visible('#image-credit') &&
      visible('#sky-wide.active'),
    'M87* on the sky',
  ).catch(async (e) => {
    await snapshot('sky-archive-error', {
      archive: visible('#archive'),
      context: visible('#sky-position'),
      pose: view.flight.pose(),
      hud: $('hud').className,
    })
    throw e
  })
  checkLocator()
  verify(
    view.flight.focus === 'dso-m87star' &&
      !view.deep.field &&
      $('sky-caption').textContent!.includes('отдельный масштаб') &&
      view.deep.lookup.get('dso-m87star')?.major === null,
    'No angular extent assigned to the M87* archive',
  )
  await frame()
  await frame()
  await snapshot('sky-m87-neighborhood')
  click('#layers')
  const images = document.querySelector<HTMLInputElement>('[data-key=images]')!
  images.click()
  images.click()
  click('#close')
  await frame()
  verify(!visible('#archive') && visible('#sky-position'), 'Layer edits must not cover the locator')
  click('#sky-return')
  await until(() => archived() && image.currentSrc === source, 'Restore the original M87* archive')
  await snapshot('sky-m87-archive')
  await back()

  await chooseResult('dso-m42', 'M 42')
  await until(
    () => view.deep.state === 'ready' && atFov(view.deep.fov(view.deep.lookup.get('dso-m42')!)),
    'Orion before selecting a nearby star',
  )
  click('#where')
  await until(() => atFov(42), 'Wide field for a neighboring star')
  const betelgeuse = view.sky.project(view.sky.find('hyg-27919')!)!
  verify(
    betelgeuse && view.pick(betelgeuse.x, betelgeuse.y) === 'hyg-27919',
    'Betelgeuse in the Orion field',
  )
  view.renderer.domElement.dispatchEvent(
    new PointerEvent('pointerup', { clientX: betelgeuse.x, clientY: betelgeuse.y, button: 0 }),
  )
  await until(() => view.flight.focus === 'hyg-27919', 'Choose Betelgeuse')
  verify(atFov(42), 'Picking a star retained the wide field')
  click('#nav-back')
  await until(
    () =>
      view.flight.focus === 'dso-m42' &&
      view.deep.state === 'ready' &&
      atFov(view.deep.fov(view.deep.lookup.get('dso-m42')!)),
    'Back to the source photograph',
  )
  await back()
}
