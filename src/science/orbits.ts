import {
  alpha5ToNumber,
  checkForDecay,
  constants,
  eciToEcf,
  eciToGeodetic,
  gstime,
  jday,
  json2satrec,
  sgp4,
  twoline2satrec,
  type OMMJsonObject,
  type SatRec,
} from 'satellite.js'

export type Vec3 = { x: number; y: number; z: number }
export type Elements = string | [string, string] | OMMJsonObject

export interface Satellite {
  id: number
  name: string
  category: string
  epoch: string
  inclination: number
  periodMin: number
  apogeeKm: number
  perigeeKm: number
  source: string
  referenceFrame: 'TEME'
  uncertaintyKm: number | null
  elements: Elements
}

export interface SatelliteState {
  position: Vec3 // Earth-fixed, km. GMST only, no polar motion.
  latitude: number
  longitude: number
  altitudeKm: number
  speedKmS: number // Inertial speed in TEME.
  dataType: 'Calculated' | 'Predicted'
  stale: boolean
  status: 'Calculated' | 'Predicted' | 'Stale'
}

export const GP_HEADER =
  'OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT'
const columns = GP_HEADER.split(',')
const selections = new WeakMap<Satellite, SatRec>()
const STALE_DAYS = 3.5
const MAX_DAYS = 14

// Only OBJECT_NAME can contain commas in this specific GP CSV schema.
function decodeRow(line: string): OMMJsonObject {
  const values = line.split(',')
  if (line.startsWith('"')) {
    const name = values.splice(0, values.length - columns.length + 1).join(',')
    if (!name.endsWith('"')) throw new Error('Незакрытые кавычки в имени объекта')
    values.unshift(name.slice(1, -1).replaceAll('""', '"'))
  }
  if (values.length !== columns.length) throw new Error('Неполная строка GP')
  const row: Record<string, string> = {}
  for (let i = 0; i < columns.length; i++) row[columns[i]] = values[i]
  return row as unknown as OMMJsonObject
}

// Display filters are conservative name matches, not a SATCAT classification.
function category(name: string) {
  if (/\bDEB\b|\bR\/B\b/.test(name)) return 'Мусор'
  if (/^(ISS \(|CSS \(|ZARYA\b|POISK$|RASSVET$|PRICHAL$)/.test(name)) return 'Станции'
  if (name.startsWith('STARLINK-')) return 'Starlink'
  if (/NAVSTAR|GLONASS|GALILEO|BEIDOU|QZS-|IRNSS/.test(name)) return 'Навигация'
  if (/^(NOAA |GOES |METEOSAT|FENGYUN|METEOR-M|HIMAWARI|METOP|JPSS)/.test(name)) return 'Метеорология'
  if (
    /^(HST\b|HUBBLE|CHANDRA|XMM-|SWIFT\b|FERMI\b|TESS\b|IXPE\b|LAGEOS|SOFIA\b|NUSTAR\b|SWARM )/.test(
      name,
    )
  )
    return 'Научные'
  if (
    /^(ONEWEB|IRIDIUM|GLOBALSTAR|ORBCOMM|EUTELSAT|INTELSAT|SES-|TDRS |KUIPER|INMARSAT|ASTRA )/.test(name)
  )
    return 'Связь'
  return 'Другие'
}

function describe(
  name: string,
  epoch: string,
  source: string,
  elements: Elements,
  rec: SatRec,
): Satellite {
  const id = alpha5ToNumber(rec.satnum)
  if (
    rec.error ||
    !name ||
    !Number.isSafeInteger(id) ||
    id < 1 ||
    id > 999999999 ||
    ![rec.jdsatepoch, rec.alta, rec.altp, rec.mo, rec.nodeo, rec.argpo, rec.bstar].every(
      Number.isFinite,
    ) ||
    !(rec.no > 0 && rec.inclo >= 0 && rec.inclo <= Math.PI && rec.ecco >= 0 && rec.ecco < 1)
  ) {
    throw new Error('Некорректные элементы орбиты ' + rec.satnum)
  }
  return {
    id,
    name,
    category: category(name),
    epoch,
    source,
    elements,
    referenceFrame: 'TEME',
    uncertaintyKm: null,
    inclination: rec.inclo * constants.rad2deg,
    periodMin: constants.twoPi / rec.nokozai,
    apogeeKm: rec.alta * constants.earthRadius,
    perigeeKm: rec.altp * constants.earthRadius,
  }
}

export function satelliteFromOmm(elements: OMMJsonObject | string, source = 'OMM'): Satellite {
  const row = typeof elements === 'string' ? decodeRow(elements) : elements
  if (
    (row.TIME_SYSTEM ?? 'UTC') !== 'UTC' ||
    (row.REF_FRAME ?? 'TEME') !== 'TEME' ||
    (row.CENTER_NAME ?? 'EARTH') !== 'EARTH' ||
    (row.MEAN_ELEMENT_THEORY ?? 'SGP4') !== 'SGP4' ||
    Number(row.EPHEMERIS_TYPE ?? 0) !== 0
  ) {
    throw new Error('Поддерживается только OMM для SGP4, Земли, TEME и UTC')
  }
  const numbers = [
    row.NORAD_CAT_ID,
    row.INCLINATION,
    row.ECCENTRICITY,
    row.MEAN_MOTION,
    row.MEAN_MOTION_DOT,
    row.MEAN_MOTION_DDOT,
    row.RA_OF_ASC_NODE,
    row.MEAN_ANOMALY,
    row.ARG_OF_PERICENTER,
    row.BSTAR,
  ]
  if (
    !numbers.every(
      (x) =>
        (typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) &&
        Number.isFinite(Number(x)),
    ) ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z?$/.test(row.EPOCH)
  ) {
    throw new Error('Повреждённые данные OMM')
  }
  const epoch = row.EPOCH.endsWith('Z') ? row.EPOCH : row.EPOCH + 'Z'
  if (
    !Number.isFinite(Date.parse(epoch)) ||
    new Date(epoch).toISOString().slice(0, 19) !== epoch.slice(0, 19)
  ) {
    throw new Error('Неверная эпоха OMM')
  }
  return describe(row.OBJECT_NAME.trim(), epoch, source, elements, json2satrec(row))
}

function checksum(line: string) {
  let sum = 0
  for (const char of line.slice(0, 68)) {
    if (char === '-') sum++
    else if (char >= '0' && char <= '9') sum += Number(char)
  }
  return line.length === 69 && line[68] === String(sum % 10)
}

export function satelliteFromTle(name: string, line1: string, line2: string, source = 'TLE'): Satellite {
  if (
    !line1.startsWith('1 ') ||
    !line2.startsWith('2 ') ||
    line1.slice(2, 7) !== line2.slice(2, 7) ||
    !checksum(line1) ||
    !checksum(line2)
  ) {
    throw new Error('Неверные строки TLE или контрольная сумма')
  }
  const rec = twoline2satrec(line1, line2)
  const epoch = new Date(Math.round((rec.jdsatepoch - 2440587.5) * 86400000)).toISOString()
  return describe(name, epoch, source, [line1, line2], rec)
}

export function initRecord(elements: Elements) {
  if (Array.isArray(elements)) return twoline2satrec(...elements)
  return json2satrec(typeof elements === 'string' ? decodeRow(elements) : elements)
}

// Keep the large mutable SGP4 records for the full catalog in the worker only.
function selectedRecord(satellite: Satellite) {
  let rec = selections.get(satellite)
  if (!rec) {
    rec = initRecord(satellite.elements)
    selections.set(satellite, rec)
  }
  return rec
}

function propagateAt(rec: SatRec, jd: number) {
  const days = jd - rec.jdsatepoch
  if (!Number.isFinite(days) || Math.abs(days) > MAX_DAYS) return null
  const state = sgp4(rec, days * constants.minutesPerDay)
  if (!state || checkForDecay(rec)) return null
  const { x, y, z } = state.position
  return Number.isFinite(x + y + z) ? state : null
}

export function satelliteState(satellite: Satellite, date: Date): SatelliteState | null {
  const rec = selectedRecord(satellite)
  const jd = jday(date)
  const state = propagateAt(rec, jd)
  if (!state) return null
  const gmst = gstime(jd)
  const { latitude, longitude, height } = eciToGeodetic(state.position, gmst)
  const { x, y, z } = state.velocity
  const dataType = date.getTime() > Date.now() ? 'Predicted' : 'Calculated'
  const stale = Math.abs(jd - rec.jdsatepoch) > STALE_DAYS
  return {
    position: eciToEcf(state.position, gmst),
    latitude: latitude * constants.rad2deg,
    longitude: longitude * constants.rad2deg,
    altitudeKm: height,
    speedKmS: Math.hypot(x, y, z),
    dataType,
    stale,
    status: stale ? 'Stale' : dataType,
  }
}

export function satelliteOrbit(satellite: Satellite, date: Date, segments = 160) {
  if (!Number.isSafeInteger(segments) || segments < 2)
    throw new RangeError('Недостаточно сегментов орбиты')
  const rec = selectedRecord(satellite)
  const jd = jday(date)
  const n = Math.max(1, Math.ceil(segments / 2))
  const step = satellite.periodMin / (2 * n * constants.minutesPerDay)
  function half(direction: number) {
    const points: Vec3[] = []
    for (let i = 0; i <= n; i++) {
      const t = jd + i * direction * step
      const state = propagateAt(rec, t)
      if (!state) break
      points.push(eciToEcf(state.position, gstime(t)))
    }
    return points
  }
  return { past: half(-1).reverse(), future: half(1) }
}

/** Float64 XYZ triplets in km. Keep indices stable when propagation fails. */
export function propagateBatch(records: SatRec[], unixMs: number) {
  const jd = jday(new Date(unixMs))
  const gmst = gstime(jd)
  const positions = new Float64Array(3 * records.length)
  for (let i = 0; i < records.length; i++) {
    const state = propagateAt(records[i], jd)
    const p = state && eciToEcf(state.position, gmst)
    positions[i * 3] = p?.x ?? NaN
    positions[i * 3 + 1] = p?.y ?? NaN
    positions[i * 3 + 2] = p?.z ?? NaN
  }
  return positions
}
