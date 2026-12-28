import type { Vec3 } from './index'

export const redshiftSurvey = {
  name: '2MRS',
  updatedAt: '2026-12-19T19:23:39Z',
  count: 43507,
  /** Adopted display scale in km/s/Mpc. */
  h0: 70,
} as const

export interface RedshiftGalaxy {
  /** Original 2MASS XSC or LGA ID, including leading zeroes and declination sign. */
  id: string
  /** Equatorial J2000 coordinates in degrees. */
  ra: number
  dec: number
  /** Barycentric cz and its reported uncertainty in km/s. */
  velocity: number
  velocityError: number | null
  /** Source code and bibliographic reference for cz. */
  source: string
  reference: string
  /** Extinction-corrected isophotal Ks magnitude and uncertainty. */
  kMag: number
  kMagError: number
  redshift: number
  /** Radial coordinate and Cartesian J2000 coordinates in redshift space, in Mpc. */
  distanceMpc: number
  position: Vec3
}

const header = 'ID\tRAJ2000\tDEJ2000\tcz\te_cz\tn_cz\tr_cz\tKcmag\te_Kcmag'
const lightSpeedKmS = 299792.458

function parseGalaxy(line: string): RedshiftGalaxy {
  const fields = line.split('\t')
  const [id, alpha, delta, cz, error, source, reference, mag, magError] = fields
  const ra = Number(alpha)
  const dec = Number(delta)
  const velocity = Number(cz)
  const sigma = Number(error)
  const kMag = Number(mag)
  const kMagError = Number(magError)
  if (
    fields.length !== 9 ||
    !/^\d{8}[+-]\d{7}$/.test(id) ||
    !/^[CDFMNOS6]$/.test(source) ||
    !/^[\w.&+:-]{19}$/.test(reference) ||
    !alpha ||
    !delta ||
    !error ||
    !(ra >= 0 && ra < 360 && dec >= -90 && dec <= 90) ||
    !Number.isInteger(velocity) ||
    velocity <= 0 ||
    velocity >= 100000 ||
    !Number.isInteger(sigma) ||
    sigma < 0 ||
    sigma > 999 ||
    !(kMag > 0 && kMag < 12 && kMagError > 0 && kMagError < 1)
  )
    throw Error('Invalid 2MRS observation')

  // This is the linear redshift-space convention. Peculiar velocities and
  // cosmic expansion both affect cz, especially in the nearby universe.
  const distanceMpc = velocity / redshiftSurvey.h0
  const longitude = (ra * Math.PI) / 180
  const latitude = (dec * Math.PI) / 180
  const radius = distanceMpc * Math.cos(latitude)
  return {
    id,
    ra,
    dec,
    velocity,
    velocityError: sigma || null,
    source,
    reference,
    kMag,
    kMagError,
    redshift: velocity / lightSpeedKmS,
    distanceMpc,
    position: [
      radius * Math.cos(longitude),
      radius * Math.sin(longitude),
      distanceMpc * Math.sin(latitude),
    ],
  }
}

/** Return the observed positive-cz sample in increasing radial order. */
export async function loadRedshifts(): Promise<RedshiftGalaxy[]> {
  const response = await fetch(import.meta.env.BASE_URL + 'deep/redshift/2mrs.tsv')
  if (!response.ok) throw Error('2MRS HTTP ' + response.status)
  const lines = (await response.text()).trimEnd().split(/\r?\n/)
  if (lines[0] !== header || lines.length !== redshiftSurvey.count + 1)
    throw Error('Unexpected 2MRS table shape')
  const ids = new Set<string>()
  const rows: RedshiftGalaxy[] = []
  let slice = performance.now()
  for (let i = 1; i < lines.length; i++) {
    const galaxy = parseGalaxy(lines[i])
    if (ids.has(galaxy.id) || galaxy.velocity < (rows.at(-1)?.velocity ?? 0))
      throw Error('Duplicate or unordered 2MRS observation')
    ids.add(galaxy.id)
    rows.push(galaxy)
    if (i % 512 === 0 && performance.now() - slice > 5) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      slice = performance.now()
    }
  }
  return rows
}
