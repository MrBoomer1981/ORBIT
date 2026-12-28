import { deepLabel, deepType, distanceLy } from '../engine/deep'
import { constellation, skyRegion as russianRegion } from '../engine/sky-context'
import type { Language } from './atlas-catalog'
import { searchDeep, type DeepId, type DeepObject } from './deep'

export { distanceLy }

const english: Partial<Record<DeepId, string>> = {
  'dso-m1': 'Crab Nebula',
  'dso-m3': 'Messier 3',
  'dso-m8': 'Lagoon Nebula',
  'dso-m13': 'Hercules Cluster',
  'dso-m16': 'Eagle Nebula',
  'dso-m17': 'Omega Nebula',
  'dso-m20': 'Trifid Nebula',
  'dso-m27': 'Dumbbell Nebula',
  'dso-m31': 'Andromeda Galaxy',
  'dso-m33': 'Triangulum Galaxy',
  'dso-m42': 'Orion Nebula',
  'dso-m45': 'Pleiades',
  'dso-m51': 'Whirlpool Galaxy',
  'dso-m57': 'Ring Nebula',
  'dso-m63': 'Sunflower Galaxy',
  'dso-m64': 'Black Eye Galaxy',
  'dso-m81': 'Bode’s Galaxy',
  'dso-m82': 'Cigar Galaxy',
  'dso-m87': 'Virgo A',
  'dso-m101': 'Pinwheel Galaxy',
  'dso-m104': 'Sombrero Galaxy',
  'dso-ngc5139': 'Omega Centauri',
  'dso-b33': 'Horsehead Nebula',
  'dso-ngc7293': 'Helix Nebula',
  'dso-ngc3372': 'Carina Nebula',
  'dso-sgr': 'Sagittarius A*',
  'dso-m87star': 'M87*',
  'dso-crab': 'Crab Pulsar',
  'dso-vela': 'Vela Pulsar',
  'dso-coma': 'Coma Cluster',
}

const types: Record<string, string> = {
  G: 'Galaxy',
  GPair: 'Galaxy pair',
  GTrpl: 'Galaxy triplet',
  GGroup: 'Galaxy group',
  OCl: 'Open cluster',
  '*Ass': 'Stellar association',
  GCl: 'Globular cluster',
  'Cl+N': 'Nebula and cluster',
  PN: 'Planetary nebula',
  HII: 'H II region',
  DrkN: 'Dark nebula',
  EmN: 'Emission nebula',
  Neb: 'Nebula',
  RfN: 'Reflection nebula',
  SNR: 'Supernova remnant',
  '**': 'Double star',
  BH: 'Black hole',
  PSR: 'Pulsar',
  Abell: 'Galaxy cluster',
}

// IAU names (https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx).
// OpenNGC uses Se1 and Se2 for the two parts of Serpens.
const constellations: Record<string, string> = {
  And: 'Andromeda',
  Ant: 'Antlia',
  Aps: 'Apus',
  Aql: 'Aquila',
  Aqr: 'Aquarius',
  Ara: 'Ara',
  Ari: 'Aries',
  Aur: 'Auriga',
  Boo: 'Boötes',
  Cae: 'Caelum',
  Cam: 'Camelopardalis',
  Cap: 'Capricornus',
  Car: 'Carina',
  Cas: 'Cassiopeia',
  Cen: 'Centaurus',
  Cep: 'Cepheus',
  Cet: 'Cetus',
  Cha: 'Chamaeleon',
  Cir: 'Circinus',
  CMa: 'Canis Major',
  CMi: 'Canis Minor',
  Cnc: 'Cancer',
  Col: 'Columba',
  Com: 'Coma Berenices',
  CrA: 'Corona Australis',
  CrB: 'Corona Borealis',
  Crt: 'Crater',
  Cru: 'Crux',
  Crv: 'Corvus',
  CVn: 'Canes Venatici',
  Cyg: 'Cygnus',
  Del: 'Delphinus',
  Dor: 'Dorado',
  Dra: 'Draco',
  Equ: 'Equuleus',
  Eri: 'Eridanus',
  For: 'Fornax',
  Gem: 'Gemini',
  Gru: 'Grus',
  Her: 'Hercules',
  Hor: 'Horologium',
  Hya: 'Hydra',
  Hyi: 'Hydrus',
  Ind: 'Indus',
  Lac: 'Lacerta',
  Leo: 'Leo',
  Lep: 'Lepus',
  Lib: 'Libra',
  LMi: 'Leo Minor',
  Lup: 'Lupus',
  Lyn: 'Lynx',
  Lyr: 'Lyra',
  Men: 'Mensa',
  Mic: 'Microscopium',
  Mon: 'Monoceros',
  Mus: 'Musca',
  Nor: 'Norma',
  Oct: 'Octans',
  Oph: 'Ophiuchus',
  Ori: 'Orion',
  Pav: 'Pavo',
  Peg: 'Pegasus',
  Per: 'Perseus',
  Phe: 'Phoenix',
  Pic: 'Pictor',
  PsA: 'Piscis Austrinus',
  Psc: 'Pisces',
  Pup: 'Puppis',
  Pyx: 'Pyxis',
  Ret: 'Reticulum',
  Scl: 'Sculptor',
  Sco: 'Scorpius',
  Sct: 'Scutum',
  Ser: 'Serpens',
  Se1: 'Serpens',
  Se2: 'Serpens',
  Sex: 'Sextans',
  Sge: 'Sagitta',
  Sgr: 'Sagittarius',
  Tau: 'Taurus',
  Tel: 'Telescopium',
  TrA: 'Triangulum Australe',
  Tri: 'Triangulum',
  Tuc: 'Tucana',
  UMa: 'Ursa Major',
  UMi: 'Ursa Minor',
  Vel: 'Vela',
  Vir: 'Virgo',
  Vol: 'Volans',
  Vul: 'Vulpecula',
}

export function skyTitle(o: DeepObject, lang: Language) {
  return lang === 'ru' ? deepLabel(o) : (english[o.id] ?? o.designation)
}

export function skyType(o: DeepObject, lang: Language) {
  return lang === 'ru' ? deepType(o) : (types[o.type] ?? 'Catalog object')
}

export function skyConstellation(o: DeepObject | string, lang: Language) {
  const code = typeof o === 'string' ? o : o.constellation
  if (lang === 'ru') return constellation({ constellation: code })
  return constellations[code] ?? code
}

// Only the curated distance supplement supplies depth. A field's angular
// size, image scale and catalog redshift have no role in this decision.
export function isSpatial(o: DeepObject): boolean {
  const ly = distanceLy(o.id)
  return (
    ly !== undefined &&
    Number.isFinite(ly) &&
    ly > 0 &&
    (o.kind === 'nebula' ||
      o.kind === 'open' ||
      o.kind === 'globular' ||
      o.id === 'dso-sgr' ||
      o.type === 'PSR')
  )
}

export function skyRegion(o: DeepObject, lang: Language) {
  if (lang === 'ru') return russianRegion(o)
  if (o.id === 'dso-sgr') return 'Center of the Milky Way'
  if (o.id === 'dso-m87star') return 'Galaxy M 87 · outside the Milky Way'
  if (o.kind === 'galaxy' || o.kind === 'group') return 'Outside the Milky Way'
  return isSpatial(o) ? 'Milky Way' : 'Direction on the sky'
}

const aliases: Partial<Record<DeepId, string[]>> = {
  'dso-m31': ['Andromeda', 'Галактика Андромеды'],
  'dso-m42': ['Orion', 'Орион', 'Большая туманность Ориона'],
  'dso-sgr': ['Galactic center', 'Центр Млечного Пути', 'Sgr А*'],
  'dso-m87star': ['Дева А*', 'Дева A*'],
  'dso-m87': ['Дева А', 'Galaxy M87', 'M87 Galaxy', 'Галактика М87', 'Галактика M87'],
}

// Use the original search ranking and ID normalization. Keep extra aliases
// isolated from the classic catalog and return the original object references.
const indexes = new WeakMap<DeepObject[], { rows: DeepObject[]; originals: Map<DeepId, DeepObject> }>()
export function searchSky(objects: DeepObject[], query: string, limit = 40): DeepObject[] {
  if (!query.trim() || limit <= 0) return []
  let index = indexes.get(objects)
  if (!index) {
    const originals = new Map<DeepId, DeepObject>()
    // Break ties on shared aliases in favor of the named atlas entry.
    // “Eagle Nebula” identifies both M 16 and IC 4703 in OpenNGC.
    const named: DeepObject[] = []
    const other: DeepObject[] = []
    for (const o of objects) {
      if (!english[o.id]) {
        other.push(o)
        continue
      }
      originals.set(o.id, o)
      const labels = [deepLabel(o), skyTitle(o, 'en'), deepType(o), skyType(o, 'en')]
      named.push({ ...o, aliases: [...o.aliases, ...labels, ...(aliases[o.id] ?? [])] })
    }
    index = { rows: named.concat(other), originals }
    indexes.set(objects, index)
  }
  const { rows, originals } = index
  return searchDeep(rows, query, limit).map((o) => originals.get(o.id) ?? o)
}
