import type { PlanetId } from '../astro/planets'

export type Feed = 'noaa' | 'gcn'
export type Kind = 'flare' | 'circular' | 'phase' | 'eclipse' | 'planet'
export type EventTargetId = 'sun' | 'moon' | 'earth' | PlanetId
export interface SpaceEvent {
  id: string // Stable, unique across sources
  source: Feed | 'calendar'
  kind: Kind
  at: number // UTC milliseconds, event instant or publication time for a circular
  title: string
  details: [string, string][] // User-facing property labels and values
  target?: EventTargetId
  value?: number // Peak flux in W/m² for flares
  revision?: number // UTC milliseconds from the source
  status?: 'correction' | 'retraction'
}
export interface Bundle extends Snapshot {
  previous?: Snapshot
}
export interface Snapshot {
  source: Feed
  fetchedAt: number
  events: SpaceEvent[]
}
