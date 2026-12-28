import { day, minute, validEvent, type Edition } from './archive'
import type { Kind, SpaceEvent } from './types'

export const categories: Kind[] = ['flare', 'circular', 'eclipse', 'phase', 'planet']
export const thresholds = [0, 1e-6, 1e-5, 1e-4]
export const leads = [15, 60, 360, 1440]
export interface Notice {
  event: SpaceEvent
  delivered: number
  reason: 'new' | 'update' | 'reminder'
}
export function defaults() {
  return {
    enabled: {} as Partial<Record<Kind, number>>,
    lead: 60,
    threshold: 1e-5,
    native: false,
    reminders: [] as SpaceEvent[],
    notices: [] as Notice[],
    readAt: 0,
  }
}
export type Preferences = ReturnType<typeof defaults>
export function restoreAlerts(raw: unknown) {
  const p = raw as Preferences
  if (
    !p ||
    typeof p.native !== 'boolean' ||
    !p.enabled ||
    typeof p.enabled !== 'object' ||
    !Object.entries(p.enabled).every(
      ([k, v]) => categories.includes(k as Kind) && Number.isSafeInteger(v) && v > 0,
    ) ||
    !thresholds.includes(p.threshold) ||
    !leads.includes(p.lead) ||
    !Number.isSafeInteger(p.readAt) ||
    !Array.isArray(p.reminders) ||
    p.reminders.length > 100 ||
    !p.reminders.every((e) => validEvent(e) && e.source === 'calendar') ||
    !Array.isArray(p.notices) ||
    p.notices.length > 100 ||
    !p.notices.every(
      (n) =>
        n &&
        Number.isSafeInteger(n.delivered) &&
        ['new', 'update', 'reminder'].includes(n.reason) &&
        validEvent(n.event),
    )
  )
    return defaults()
  return p
}

// A successful archive transaction emits only new or changed IDs. Source
// timestamps keep a first sync after a long outage from replaying old news.
export function news(p: Preferences, entries: Edition[], now: number): Notice[] {
  const notices: Notice[] = []
  for (const { event, reason } of entries) {
    const since = p.enabled[event.kind]
    if (!since || reason === 'import') continue
    const relevant = reason === 'update' ? (event.revision ?? event.at) : event.at
    if (relevant < now - day || (reason === 'new' && relevant < since)) continue
    if (event.kind === 'flare' && (event.value ?? 0) < p.threshold) continue
    notices.push({ event, reason, delivered: now })
  }
  return notices
}

export function due(p: Preferences, schedule: SpaceEvent[], now: number) {
  const already = new Set(p.notices.map((n) => n.event.id))
  const reminders = new Set(p.reminders.map((e) => e.id))
  const notices: Notice[] = []
  for (const event of [...schedule, ...p.reminders]) {
    if (
      event.source !== 'calendar' ||
      (!p.enabled[event.kind] && !reminders.has(event.id)) ||
      already.has(event.id) ||
      event.at < now ||
      event.at > now + p.lead * minute
    )
      continue
    already.add(event.id)
    notices.push({ event, reason: 'reminder', delivered: now })
  }
  return notices
}
