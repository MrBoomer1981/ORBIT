import type { SpaceEvent } from './types'

function label(value: unknown, limit: number) {
  if (typeof value !== 'string' || value.length > limit) throw Error('Invalid GCN metadata')
  const text = value.replace(/\s+/gu, ' ').trim()
  if (!text || /[\p{Cc}\p{Bidi_Control}]/u.test(text)) throw Error('Invalid GCN label')
  return text
}

// Each Circular is a publication. Several reports may concern the same transient.
export function parseGcn(text: string, fetchedAt: number): SpaceEvent[] {
  const rows: unknown = JSON.parse(text)
  if (!Number.isSafeInteger(fetchedAt) || !Array.isArray(rows) || !rows.length || rows.length > 10)
    throw Error('Invalid GCN response')

  let previous = 100_000_000
  return rows.map(({ circularId, subject, createdOn, editedOn, version, eventId, eventType }) => {
    if (!Number.isInteger(circularId) || circularId <= 0 || circularId >= previous)
      throw Error('Invalid GCN number')
    previous = circularId
    const latest = fetchedAt + 5 * 60_000
    if (
      !Number.isSafeInteger(createdOn) ||
      createdOn < fetchedAt - 30 * 86_400_000 ||
      createdOn > latest ||
      (editedOn !== undefined &&
        (!Number.isSafeInteger(editedOn) || editedOn < createdOn || editedOn > latest))
    )
      throw Error('Invalid GCN publication or revision time')

    const title = label(subject, 512)
    const details: SpaceEvent['details'] = [['Циркуляр', 'GCN ' + circularId]]
    if (eventId !== undefined && eventId !== '') details.push(['Событие GCN', label(eventId, 120)])
    if (eventType !== undefined) {
      if (!Array.isArray(eventType) || eventType.length > 16) throw Error('Invalid GCN event types')
      if (eventType.length) details.push(['Метки GCN', eventType.map((t) => label(t, 80)).join(', ')])
    }
    if (version !== undefined) {
      if (!Number.isSafeInteger(version) || version < 1) throw Error('Invalid GCN version')
      details.push(['Версия', String(version)])
    }
    const result: SpaceEvent = {
      id: 'gcn:' + circularId,
      source: 'gcn',
      kind: 'circular',
      at: createdOn,
      title,
      details,
    }
    if (editedOn !== undefined) result.revision = editedOn
    // A retraction may be a separate report. Never invalidate another Circular by association.
    if (/\bretract(?:ion|ed|ing|s)?\b/i.test(title)) result.status = 'retraction'
    else if (editedOn !== undefined || version > 1 || /\b(?:errat(?:um|a)|correction)\b/i.test(title))
      result.status = 'correction'
    return result
  })
}
