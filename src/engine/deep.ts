import { loadDeep, type DeepObject, type DeepId } from '../astro/deep'

export interface Field {
  id: DeepId
  file: string
  survey: string
  credit: string
  url: string
  ra: number
  dec: number
  width: number
  height?: number
  northRight?: number
  defaultFov?: number
}

export const deepNames: Partial<Record<DeepId, string>> = {
  'dso-m1': 'Крабовидная туманность',
  'dso-m3': 'Мессье 3',
  'dso-m8': 'Лагуна',
  'dso-m13': 'Скопление Геркулеса',
  'dso-m16': 'Орёл',
  'dso-m17': 'Омега',
  'dso-m20': 'Тройная туманность',
  'dso-m27': 'Гантель',
  'dso-m31': 'Андромеда',
  'dso-m33': 'Галактика Треугольника',
  'dso-m42': 'Туманность Ориона',
  'dso-m45': 'Плеяды',
  'dso-m51': 'Водоворот',
  'dso-m57': 'Кольцо',
  'dso-m63': 'Подсолнух',
  'dso-m64': 'Чёрный Глаз',
  'dso-m81': 'Галактика Боде',
  'dso-m82': 'Сигара',
  'dso-m87': 'Дева A',
  'dso-m101': 'Вертушка',
  'dso-m104': 'Сомбреро',
  'dso-ngc5139': 'Омега Центавра',
  'dso-b33': 'Конская Голова',
  'dso-ngc7293': 'Улитка',
  'dso-ngc3372': 'Киль',
  'dso-sgr': 'Стрелец A*',
  'dso-crab': 'Пульсар Краба',
  'dso-vela': 'Пульсар Парусов',
  'dso-coma': 'Скопление Волос Вероники',
}
const aliases: Partial<Record<DeepId, string>> = {
  'dso-m31': 'Галактика Андромеды',
  'dso-m51': 'Галактика Водоворот',
  'dso-m33': 'Треугольник',
  'dso-m1': 'Краб',
  'dso-m42': 'Орион',
  'dso-m13': 'Геркулес',
  'dso-m16': 'Туманность Орёл',
  'dso-m57': 'Туманность Кольцо',
  'dso-m8': 'Туманность Лагуна',
  'dso-m104': 'Галактика Сомбреро',
}
const messierLy: Record<string, number> = {
  1: 6500,
  3: 34000,
  8: 5200,
  13: 25000,
  16: 7000,
  20: 5000,
  27: 1200,
  31: 2500000,
  33: 3000000,
  42: 1500,
  45: 445,
  51: 31000000,
  57: 2000,
  81: 11600000,
  82: 12000000,
  87: 55000000,
  101: 25000000,
  104: 28000000,
  64: 17000000,
  63: 27000000,
  106: 24000000,
  17: 5500,
  78: 1600,
  100: 56000000,
}

export const archive: Partial<
  Record<
    DeepId,
    { file: string; credit: string; caption: string; ly: number; mass?: string; period?: number }
  >
> = {
  'dso-sgr': {
    file: 'sgr.jpg',
    credit: 'EHT Collaboration',
    caption: 'Радиореконструкция EHT · 2022',
    ly: 27000,
    mass: '4 млн',
  },
  'dso-m87star': {
    file: 'm87.jpg',
    credit: 'EHT Collaboration',
    caption: 'Радиореконструкция EHT · 2019',
    ly: 55000000,
    mass: '6,5 млрд',
  },
  'dso-crab': {
    file: 'crab.jpg',
    credit: 'X-ray: NASA/CXC/SAO; Optical: NASA/STScI; Infrared: NASA-JPL-Caltech',
    caption: 'Окрестности пульсара · 2018',
    ly: 6500,
    period: 33,
  },
  'dso-vela': {
    file: 'vela.jpg',
    credit: 'NASA/CXC/Univ of Toronto/M.Durant et al',
    caption: 'Рентгеновский снимок Chandra · 2013',
    ly: 1000,
    period: 89,
  },
}
export function distanceLy(id: DeepId) {
  if (id === 'dso-coma') return 330000000
  return archive[id]?.ly ?? (id.startsWith('dso-m') ? messierLy[id.slice(5)] : undefined)
}
const types: Record<string, string> = {
  G: 'Галактика',
  GPair: 'Пара галактик',
  GTrpl: 'Триплет галактик',
  GGroup: 'Группа галактик',
  OCl: 'Рассеянное скопление',
  '*Ass': 'Ассоциация звёзд',
  GCl: 'Шаровое скопление',
  'Cl+N': 'Туманность и скопление',
  PN: 'Планетарная туманность',
  HII: 'Область H II',
  DrkN: 'Тёмная туманность',
  EmN: 'Эмиссионная туманность',
  Neb: 'Туманность',
  RfN: 'Отражательная туманность',
  SNR: 'Остаток сверхновой',
  '**': 'Двойная звезда',
  BH: 'Чёрная дыра',
  PSR: 'Пульсар',
  Abell: 'Скопление галактик',
}
export function deepType(o: DeepObject) {
  return types[o.type] ?? 'Объект каталога'
}
export function deepLabel(o: DeepObject) {
  return deepNames[o.id] ?? o.designation
}

function extra(
  id: DeepId,
  designation: string,
  aliases: string[],
  type: string,
  ra: number,
  dec: number,
  constellation: string,
): DeepObject {
  return {
    id,
    designation,
    aliases,
    type,
    ra,
    dec,
    constellation,
    kind: type === 'Abell' ? 'group' : 'other',
    major: null,
    minor: null,
    angle: null,
    mag: null,
    band: null,
    redshift: type === 'Abell' ? 0.023 : null,
  }
}

const dataUrl = import.meta.env.BASE_URL + 'deep/'
export const fieldUrl = (file: string) => dataUrl + 'fields/' + file
export const compactUrl = (file: string) => dataUrl + 'compact/' + file

export class DeepCatalog {
  objects: DeepObject[] = []
  lookup = new Map<DeepId, DeepObject>()
  fields = new Map<DeepId, Field>()
  failed = false
  imagesFailed = false
  fieldsUpdatedAt = ''
  ready = this.load()

  private async load() {
    const [data, metadata] = await Promise.allSettled([
      loadDeep(),
      fetch(fieldUrl('manifest.json')).then((r) => r.json()),
    ])
    if (data.status === 'rejected') this.failed = true
    this.objects = [
      extra(
        'dso-sgr',
        'Sgr A*',
        ['Sagittarius A*', 'Стрелец А*', 'центр Галактики'],
        'BH',
        266.416815837,
        -29.0078430557,
        'Sgr',
      ),
      extra('dso-m87star', 'M87*', ['М87*', 'Virgo A*'], 'BH', 187.70593075, 12.39112325, 'Vir'),
      extra(
        'dso-vela',
        'PSR J0835-4510',
        ['Vela Pulsar', 'PSR B0833-45'],
        'PSR',
        15 * (8 + 35 / 60 + 20.6 / 3600),
        -(45 + 10 / 60 + 35 / 3600),
        'Vel',
      ),
      extra(
        'dso-crab',
        'PSR J0534+2200',
        ['Crab Pulsar', 'PSR B0531+21'],
        'PSR',
        15 * (5 + 34 / 60 + 31.973 / 3600),
        22 + 52.061 / 3600,
        'Tau',
      ),
      extra(
        'dso-coma',
        'Abell 1656',
        ['Coma Cluster', 'Скопление Кома'],
        'Abell',
        194.9531,
        27.9807,
        'Com',
      ),
      ...(data.status === 'fulfilled' ? data.value : []),
    ]
    for (const o of this.objects) {
      this.lookup.set(o.id, o)
      const name = deepNames[o.id]
      if (name) o.aliases.push(name)
      if (aliases[o.id]) o.aliases.push(aliases[o.id]!)
      if (name || archive[o.id]) o.aliases.push(deepType(o))
    }
    if (metadata.status === 'fulfilled' && Array.isArray(metadata.value?.fields)) {
      this.fieldsUpdatedAt = metadata.value.updatedAt
      for (const field of metadata.value.fields as Field[]) {
        if (
          field &&
          this.lookup.has(field.id) &&
          field.width > 0 &&
          field.width < 90 &&
          Number.isFinite(field.ra) &&
          Number.isFinite(field.dec) &&
          field.credit &&
          /^[\w.-]+$/.test(field.file)
        )
          this.fields.set(field.id, field)
      }
    } else this.imagesFailed = true
  }
  fov(o: DeepObject) {
    const field = this.fields.get(o.id)
    if (field)
      return field.defaultFov ?? Math.min(field.width * 0.92, (field.height ?? field.width) * 0.93)
    return archive[o.id] ? 6 : Math.min(20, Math.max(1, (o.major ?? 45) / 20))
  }
}
