import type { StarId } from '../engine/destinations'
import { alphaA, alphaB, hosts, proxima, trappist, type ExoplanetId, type Exoplanet } from './exoplanets'

export const alpha: StarId[] = [alphaA, alphaB, proxima]
export const storyKeys = new Map<StarId, string>([
  [alphaA, 'a'],
  [alphaB, 'b'],
  [proxima, 'proxima'],
  [trappist, 'trappist'],
])
export const companions = new Map<ExoplanetId, Exoplanet>()
for (const host of Object.values(hosts))
  for (const planet of host?.planets ?? []) companions.set(planet.id, planet)

export function isCompanion(id: string): id is ExoplanetId {
  return companions.has(id as ExoplanetId)
}

export function companion(id: string) {
  return isCompanion(id) ? companions.get(id)! : undefined
}

export function systemHost(id: string) {
  const star = companion(id)?.host ?? id
  return hosts[star as StarId]
}
