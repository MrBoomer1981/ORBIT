import type { DeepId } from '../astro/deep'
import { planets, type PlanetId } from '../astro/planets'
import { visitors, type VisitorId } from '../astro/visitors'

export const AU = 149597870.7
export const majorIds = [
  'mercury',
  'venus',
  'earth',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
] as const
export const galilean = ['io', 'europa', 'ganymede', 'callisto'] as const
export const planetIds = Object.keys(planets) as PlanetId[]
export const visitorIds = Object.keys(visitors) as VisitorId[]
export const missions = visitorIds.filter((id) => visitors[id].type === 'mission')
export const smallBodies = visitorIds.filter((id) => visitors[id].type !== 'mission')
export const overviews = {
  inner: { name: 'Внутренние планеты', radius: 1.75 * AU, hint: 'От Меркурия до Марса' },
  system: { name: 'Солнечная система', radius: 31 * AU, hint: 'Восемь планет' },
  lunar: { name: 'Земля и Луна', radius: 440000, hint: 'Орбита Луны и МКС' },
  jovian: { name: 'Система Юпитера', radius: 1.97e6, hint: 'Галилеевы спутники' },
  reach: { name: 'Дальние миссии', radius: 160 * AU, hint: 'За орбитой Нептуна' },
  minor: { name: 'Малые тела', radius: 5.2 * AU, hint: 'Астероиды и кометы' },
}
export type Overview = keyof typeof overviews
export type StarId = `gaia-${string}` | `hyg-${number}`
export type MapId = 'web' | `web-${string}`
export type Target =
  DeepId | MapId | 'earth' | 'moon' | 'sun' | PlanetId | VisitorId | Overview | StarId | number
export const isStar = (id: unknown): id is StarId =>
  typeof id === 'string' && /^(gaia|hyg)-\d+$/.test(id)
export const isDeep = (id: unknown): id is DeepId => typeof id === 'string' && id.startsWith('dso-')
export const isSky = (id: Target): id is StarId | DeepId => isStar(id) || isDeep(id)
export const isMap = (id: Target): id is MapId =>
  typeof id === 'string' && (id === 'web' || id.startsWith('web-'))
export const isOverview = (id: Target): id is Overview =>
  typeof id === 'string' && Object.hasOwn(overviews, id)
export const isPlanet = (id: unknown): id is PlanetId =>
  typeof id === 'string' && Object.hasOwn(planets, id)
export const isVisitor = (id: Target): id is VisitorId =>
  typeof id === 'string' && Object.hasOwn(visitors, id)
export const isJovian = (id: unknown) =>
  id === 'jovian' || id === 'jupiter' || (isPlanet(id) && planets[id].parent === 'jupiter')
export const visitorKinds = {
  asteroid: 'Астероид',
  dwarf: 'Карликовая планета',
  comet: 'Комета',
  mission: 'Космический аппарат',
}
export function classification(id: Target) {
  if (isMap(id)) return id === 'web' ? 'Карта галактик' : 'Галактика · 2MRS'
  if (isDeep(id)) return 'Глубокий космос'
  if (isStar(id)) return id.startsWith('gaia') ? 'Gaia DR3' : 'HYG 4.1'
  if (isVisitor(id)) return visitorKinds[visitors[id].type]
  if (isOverview(id)) return 'Обзор орбит'
  if (id === 'moon' || (isPlanet(id) && planets[id].parent === 'jupiter')) return 'Естественный спутник'
  if (id === 'sun') return 'Звезда'
  return 'Планета'
}
export function parentView(id: Target): Overview {
  if (typeof id === 'number' || id === 'earth' || id === 'moon') return 'lunar'
  if (isJovian(id) && id !== 'jovian') return 'jovian'
  if (id === 'lunar' || id === 'mercury' || id === 'venus' || id === 'mars' || id === 'sun')
    return 'inner'
  if (isVisitor(id)) return visitors[id].type === 'mission' ? 'reach' : 'minor'
  return 'system'
}
export function trackIds(id: Target): VisitorId[] {
  if (isVisitor(id)) return [id]
  if (id === 'reach') return missions
  if (id === 'minor') return smallBodies
  return []
}
