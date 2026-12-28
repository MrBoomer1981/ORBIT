import type { DeepObject } from '../astro/deep'
import { archive, distanceLy } from './deep'

// The catalogue supplies the IAU abbreviation. Keep it alongside the
// localized display name in the scientific readout.
const constellations: Record<string, string> = {
  And: 'Андромеда',
  Ant: 'Насос',
  Aps: 'Райская Птица',
  Aqr: 'Водолей',
  Aql: 'Орёл',
  Ara: 'Жертвенник',
  Ari: 'Овен',
  Aur: 'Возничий',
  Boo: 'Волопас',
  Cae: 'Резец',
  Cam: 'Жираф',
  Cnc: 'Рак',
  CVn: 'Гончие Псы',
  CMa: 'Большой Пёс',
  CMi: 'Малый Пёс',
  Cap: 'Козерог',
  Car: 'Киль',
  Cas: 'Кассиопея',
  Cen: 'Центавр',
  Cep: 'Цефей',
  Cet: 'Кит',
  Cha: 'Хамелеон',
  Cir: 'Циркуль',
  Col: 'Голубь',
  Com: 'Волосы Вероники',
  CrA: 'Южная Корона',
  CrB: 'Северная Корона',
  Crv: 'Ворон',
  Crt: 'Чаша',
  Cru: 'Южный Крест',
  Cyg: 'Лебедь',
  Del: 'Дельфин',
  Dor: 'Золотая Рыба',
  Dra: 'Дракон',
  Equ: 'Малый Конь',
  Eri: 'Эридан',
  For: 'Печь',
  Gem: 'Близнецы',
  Gru: 'Журавль',
  Her: 'Геркулес',
  Hor: 'Часы',
  Hya: 'Гидра',
  Hyi: 'Южная Гидра',
  Ind: 'Индеец',
  Lac: 'Ящерица',
  Leo: 'Лев',
  LMi: 'Малый Лев',
  Lep: 'Заяц',
  Lib: 'Весы',
  Lup: 'Волк',
  Lyn: 'Рысь',
  Lyr: 'Лира',
  Men: 'Столовая Гора',
  Mic: 'Микроскоп',
  Mon: 'Единорог',
  Mus: 'Муха',
  Nor: 'Наугольник',
  Oct: 'Октант',
  Oph: 'Змееносец',
  Ori: 'Орион',
  Pav: 'Павлин',
  Peg: 'Пегас',
  Per: 'Персей',
  Phe: 'Феникс',
  Pic: 'Живописец',
  Psc: 'Рыбы',
  PsA: 'Южная Рыба',
  Pup: 'Корма',
  Pyx: 'Компас',
  Ret: 'Сетка',
  Sge: 'Стрела',
  Sgr: 'Стрелец',
  Sco: 'Скорпион',
  Scl: 'Скульптор',
  Sct: 'Щит',
  Ser: 'Змея',
  Se1: 'Змея',
  Se2: 'Змея',
  Sex: 'Секстант',
  Tau: 'Телец',
  Tel: 'Телескоп',
  Tri: 'Треугольник',
  TrA: 'Южный Треугольник',
  Tuc: 'Тукан',
  UMa: 'Большая Медведица',
  UMi: 'Малая Медведица',
  Vel: 'Паруса',
  Vir: 'Дева',
  Vol: 'Летучая Рыба',
  Vul: 'Лисичка',
}
export const constellation = (o: Pick<DeepObject, 'constellation'>) =>
  constellations[o.constellation] ?? o.constellation

export function skyRegion(o: DeepObject) {
  if (o.id === 'dso-sgr') return 'Центр Млечного Пути'
  if (o.id === 'dso-m87star') return 'Галактика M 87 · за пределами Млечного Пути'
  if (o.kind === 'galaxy' || o.id === 'dso-coma' || ['GPair', 'GGroup', 'GTrpl'].includes(o.type))
    return 'За пределами Млечного Пути'
  if (
    distanceLy(o.id) &&
    (o.kind === 'nebula' || o.kind === 'globular' || o.kind === 'open' || archive[o.id])
  )
    return 'Млечный Путь'
  return 'Направление на небе'
}

export function depthComparison(o: DeepObject) {
  const ly = distanceLy(o.id)
  if (!ly) return
  const ref = ly > 5e6 ? 'dso-m31' : ly >= 15000 && ly <= 50000 ? 'dso-m42' : 'dso-sgr'
  const base = distanceLy(ref)!
  return {
    ly,
    ratio: Math.max(ly, base) / Math.min(ly, base),
    farther: ly > base,
    reference:
      ref === 'dso-m31'
        ? 'галактика Андромеды'
        : ref === 'dso-m42'
          ? 'туманность Ориона'
          : 'центр Млечного Пути',
  }
}
