import type { StarId } from '../engine/destinations'

// Offline snapshot. See docs/exoplanets.md for the source selection and exceptions.
export const checkedOn = '2026-12-28'
export const alphaA = 'hyg-71456'
export const alphaB = 'hyg-71453'
export const proxima = 'gaia-5853498713190525696'
export const trappist = 'gaia-2635476908753563008'

type TrappistLetter = 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h'
export type ExoplanetId = `proxima-${'b' | 'd'}` | `trappist-${TrappistLetter}`
export interface Source {
  title: string
  url: string
}

/** Uncertainties are positive offsets from the central value. */
export interface Measurement {
  value: number
  plus?: number
  minus?: number
}

export interface Exoplanet {
  id: ExoplanetId
  host: StarId
  letter: string
  year: number
  method: 'rv' | 'transit'
  /** Days. */
  period: Measurement
  /** Semimajor axis in au. */
  axis: Measurement
  /** Earth masses. For radial velocities this is M sin i. */
  mass: Measurement
  minimumMass: boolean
  /** Earth radii. Omitted if the archive only has a mass-based estimate. */
  radius?: Measurement
  sources: Source[]
}

/** Stellar mass, radius and bolometric luminosity in solar units. Effective temperature in K. */
export interface Host {
  id: StarId
  system: 'alpha' | 'trappist'
  spectral: string
  mass: Measurement
  radius: Measurement
  luminosity: Measurement
  temperature: Measurement
  planets: Exoplanet[]
  sources: Source[]
}

const alphaArchive = {
  title: 'NASA Exoplanet Archive',
  url: 'https://exoplanetarchive.ipac.caltech.edu/overview/Proxima%20Cen',
}
const pairSources = [
  alphaArchive,
  { title: 'Akeson et al. (2021)', url: 'https://doi.org/10.3847/1538-3881/abfaff' },
  { title: 'Kervella et al. (2017)', url: 'https://doi.org/10.1051/0004-6361/201629505' },
]
const proximaSources = [
  alphaArchive,
  { title: 'Suárez Mascareño et al. (2025)', url: 'https://doi.org/10.1051/0004-6361/202553728' },
]
const trappistSources = [
  {
    title: 'NASA Exoplanet Archive',
    url: 'https://exoplanetarchive.ipac.caltech.edu/overview/TRAPPIST-1',
  },
  { title: 'Agol et al. (2021)', url: 'https://doi.org/10.3847/PSJ/abd022' },
]

function measured(value: number, plus: number, minus = plus): Measurement {
  return { value, plus, minus }
}

function proximaPlanet(
  letter: 'b' | 'd',
  data: Pick<Exoplanet, 'year' | 'period' | 'axis' | 'mass'>,
): Exoplanet {
  return {
    id: `proxima-${letter}`,
    host: proxima,
    letter,
    method: 'rv',
    minimumMass: true,
    sources: proximaSources,
    ...data,
  }
}

function trappistPlanet(
  letter: TrappistLetter,
  data: Pick<Exoplanet, 'year' | 'period' | 'axis' | 'mass'> & { radius: Measurement },
): Exoplanet {
  return {
    id: `trappist-${letter}`,
    host: trappist,
    letter,
    method: 'transit',
    minimumMass: false,
    sources: trappistSources,
    ...data,
  }
}

/** An empty list means zero confirmed planets in this snapshot. Other stars have no record. */
export const hosts: Partial<Record<StarId, Host>> = {
  [alphaA]: {
    id: alphaA,
    system: 'alpha',
    spectral: 'G2 V',
    mass: measured(1.0788, 0.0029),
    radius: measured(1.2175, 0.0055),
    luminosity: measured(1.5059, 0.0019),
    temperature: measured(5795, 19),
    sources: pairSources,
    planets: [],
  },
  [alphaB]: {
    id: alphaB,
    system: 'alpha',
    spectral: 'K1 V',
    mass: measured(0.9092, 0.0025),
    radius: measured(0.8591, 0.0036),
    luminosity: measured(0.4981, 0.0007),
    temperature: measured(5231, 21),
    sources: pairSources,
    planets: [],
  },
  [proxima]: {
    id: proxima,
    system: 'alpha',
    spectral: 'M5.5 V',
    mass: measured(0.1221, 0.0022),
    radius: measured(0.141, 0.021),
    luminosity: measured(0.00151, 0.00008),
    temperature: measured(2900, 100),
    sources: proximaSources,
    planets: [
      proximaPlanet('d', {
        year: 2025,
        period: measured(5.12338, 0.00035),
        axis: measured(0.02881, 0.00017),
        mass: measured(0.26, 0.038),
      }),
      proximaPlanet('b', {
        year: 2016,
        period: measured(11.18465, 0.00053),
        axis: measured(0.04848, 0.00029),
        mass: measured(1.055, 0.055),
      }),
    ],
  },
  [trappist]: {
    id: trappist,
    system: 'trappist',
    spectral: 'M8.0 V',
    mass: measured(0.0898, 0.0023),
    radius: measured(0.1192, 0.0013),
    luminosity: measured(0.000553, 0.000019),
    temperature: measured(2566, 26),
    sources: trappistSources,
    planets: [
      trappistPlanet('b', {
        year: 2016,
        period: measured(1.510826, 0.000006),
        axis: measured(0.01154, 0.0001),
        mass: measured(1.374, 0.069),
        radius: measured(1.116, 0.014, 0.012),
      }),
      trappistPlanet('c', {
        year: 2016,
        period: measured(2.421937, 0.000018),
        axis: measured(0.0158, 0.00013),
        mass: measured(1.308, 0.056),
        radius: measured(1.097, 0.014, 0.012),
      }),
      trappistPlanet('d', {
        year: 2016,
        period: measured(4.049219, 0.000026),
        axis: measured(0.02227, 0.00019),
        mass: measured(0.388, 0.012),
        radius: measured(0.788, 0.011, 0.01),
      }),
      trappistPlanet('e', {
        year: 2017,
        period: measured(6.101013, 0.000035),
        // Agol et al., Table 6, 2.925 ± 0.025 in units of 10⁻² au.
        axis: measured(0.02925, 0.00025),
        mass: measured(0.692, 0.022),
        radius: measured(0.92, 0.013, 0.012),
      }),
      trappistPlanet('f', {
        year: 2017,
        period: measured(9.20754, 0.000032),
        axis: measured(0.03849, 0.00033),
        mass: measured(1.039, 0.031),
        radius: measured(1.045, 0.013, 0.012),
      }),
      trappistPlanet('g', {
        year: 2017,
        period: measured(12.352446, 0.000054),
        axis: measured(0.04683, 0.0004),
        mass: measured(1.321, 0.038),
        radius: measured(1.129, 0.015, 0.013),
      }),
      trappistPlanet('h', {
        year: 2017,
        period: measured(18.772866, 0.000214),
        axis: measured(0.06189, 0.00053),
        mass: measured(0.326, 0.02),
        radius: measured(0.755, 0.014),
      }),
    ],
  },
}
