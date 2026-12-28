export type DeepId = `dso-${string}`
export type DeepKind = 'galaxy' | 'nebula' | 'open' | 'globular' | 'group' | 'other'

export interface DeepObject {
  id: DeepId
  designation: string
  aliases: string[]
  kind: DeepKind
  type: string
  /** Equatorial J2000 coordinates in degrees. */
  ra: number
  dec: number
  /** Catalog axes in arcminutes, position angle east of north in degrees. */
  major: number | null
  minor: number | null
  angle: number | null
  mag: number | null
  band: string | null
  constellation: string
  redshift: number | null
  /** Heliocentric radial velocity in km/s. */
  velocity?: number | null
  morphology?: string | null
}

/** Retrieval time of the pinned OpenNGC snapshot. See public/deep/catalog/NOTICE.txt. */
export const deepUpdatedAt = '2026-12-19T19:22:37Z'
const kinds: Record<string, DeepKind> = {
  G: 'galaxy',
  GPair: 'group',
  GTrpl: 'group',
  GGroup: 'group',
  OCl: 'open',
  '*Ass': 'open',
  GCl: 'globular',
  'Cl+N': 'nebula',
  PN: 'nebula',
  HII: 'nebula',
  DrkN: 'nebula',
  EmN: 'nebula',
  Neb: 'nebula',
  RfN: 'nebula',
  SNR: 'nebula',
  '**': 'other',
  Other: 'other',
}

function decodeRow(row: unknown): DeepObject {
  if (!Array.isArray(row) || row.length !== 14) throw Error('Invalid OpenNGC row length')
  const [
    designation,
    aliases,
    type,
    ra,
    dec,
    major,
    minor,
    angle,
    mag,
    band,
    constellation,
    redshift,
    velocity,
    morphology,
  ] = row
  if (
    typeof designation !== 'string' ||
    !/^[a-z]+ \d+(?:[a-z]+| NED\d+|-\d+)?$/i.test(designation) ||
    !Array.isArray(aliases) ||
    !aliases.every((s) => typeof s === 'string' && s.length) ||
    typeof type !== 'string' ||
    !Object.hasOwn(kinds, type) ||
    typeof constellation !== 'string' ||
    !/^[A-Z][A-Za-z0-9]{2}$/.test(constellation) ||
    (morphology !== null && typeof morphology !== 'string')
  )
    throw Error('Invalid OpenNGC identification')
  if (
    !Number.isFinite(ra) ||
    ra < 0 ||
    ra >= 360 ||
    !Number.isFinite(dec) ||
    dec < -90 ||
    dec > 90 ||
    ![major, minor, angle, mag, redshift, velocity].every((v) => v === null || Number.isFinite(v)) ||
    (major !== null && major <= 0) ||
    (minor !== null && (minor <= 0 || major === null || minor > major)) ||
    (angle !== null && (angle < 0 || angle >= 360)) ||
    (mag === null ? band !== null : band !== 'V' && band !== 'B')
  )
    throw Error('Invalid OpenNGC measurements for ' + designation)
  return {
    id: `dso-${designation.toLowerCase().replaceAll(' ', '')}`,
    designation,
    aliases,
    kind: kinds[type],
    type,
    ra,
    dec,
    major,
    minor,
    angle,
    mag,
    band,
    constellation,
    redshift,
    velocity,
    morphology,
  }
}

export function decodeDeep(raw: unknown) {
  if (!Array.isArray(raw) || raw.length !== 12161) throw Error('Incomplete OpenNGC snapshot')
  const objects = raw.map(decodeRow)
  if (new Set(objects.map((object) => object.id)).size !== objects.length)
    throw Error('Duplicate OpenNGC target')
  return objects
}

export async function loadDeep(): Promise<DeepObject[]> {
  const response = await fetch(import.meta.env.BASE_URL + 'deep/catalog/openngc.json')
  if (!response.ok) throw Error('OpenNGC HTTP ' + response.status)
  return decodeDeep(await response.json())
}

// Retain suffixes and asterisks so M87, M87* and NED components remain distinct.
function canonical(text: string) {
  return text
    .toLowerCase()
    .replace(/\s+/g, '')
    .replaceAll('ё', 'е')
    .replace(/^(?:мессье|messier|м)(?=-?\d)/, 'm')
    .replace(/^(?:caldwell|колдуэлл)(?=-?\d)/, 'c')
    .replace(/^barnard(?=-?\d)/, 'b')
    .replace(/^([a-z]+)-?0*(?=\d)/, '$1')
}

const searchKeys = new WeakMap<DeepObject, string[]>()

export function searchDeep(objects: DeepObject[], query: string, limit = 40): DeepObject[] {
  const key = canonical(query)
  if (!key || limit <= 0) return []
  const exact: DeepObject[] = []
  const prefixes: DeepObject[] = []
  const partial: DeepObject[] = []
  for (const object of objects) {
    let labels = searchKeys.get(object)
    if (!labels) {
      labels = [object.designation, ...object.aliases].map(canonical)
      searchKeys.set(object, labels)
    }
    if (labels.includes(key)) exact.push(object)
    else if (prefixes.length < limit && labels.some((label) => label.startsWith(key)))
      prefixes.push(object)
    else if (partial.length < limit && labels.some((label) => label.includes(key))) partial.push(object)
  }
  return [...exact, ...prefixes, ...partial].slice(0, limit)
}
