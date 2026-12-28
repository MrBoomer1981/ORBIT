import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { expect, it, vi } from 'vitest'
import { parseGcn } from './gcn'
import type { Snapshot } from './types'

const { fetchGcn } = createRequire(import.meta.url)('../../desktop/gcn.cjs') as {
  fetchGcn(get: (url: string) => Promise<string>): Promise<string>
}
const archive = 'https://gcn.nasa.gov/circulars'
const feed = (ids: number[]) =>
  '<feed xmlns="https://www.w3.org/2005/Atom">' +
  ids.map((id) => '<entry><link href="' + archive + '/' + id + '"></link></entry>').join('') +
  '</feed>'
const now = Date.parse('2026-12-20T13:14:47Z')
// Public metadata from https://gcn.nasa.gov/circulars/46528.json
const edited = {
  circularId: 46528,
  createdOn: 1797753684794,
  editedOn: 1797764316487,
  eventId: 'EP261216a',
  eventType: ['GRB', 'X-ray Transient'],
  subject: 'EP261216a/GRB 261216B Second EP-FXT follow-up observation',
  version: 2,
}

it('keeps publication and revision times distinct and retains the GCN identifier', () => {
  const [event] = parseGcn(JSON.stringify([edited]), now)
  expect(event).toEqual({
    id: 'gcn:46528',
    source: 'gcn',
    kind: 'circular',
    at: edited.createdOn,
    title: edited.subject,
    revision: edited.editedOn,
    status: 'correction',
    details: [
      ['Циркуляр', 'GCN 46528'],
      ['Событие GCN', edited.eventId],
      ['Метки GCN', 'GRB, X-ray Transient'],
      ['Версия', '2'],
    ],
  })
})

it('treats a separate retraction as its own publication and retains reports of the same event', () => {
  const correction = { circularId: 20, createdOn: now - 5, subject: 'Correction', eventId: 'GRB' }
  const withdrawal = {
    ...correction,
    circularId: 21,
    createdOn: now,
    subject: 'GRB: candidate retraction',
  }
  const results = parseGcn(JSON.stringify([withdrawal, correction]), now)
  expect(results.map((e) => [e.id, e.status, e.revision])).toEqual([
    ['gcn:21', 'retraction', undefined],
    ['gcn:20', 'correction', undefined],
  ])
})

it('rejects duplicate numbers, invalid metadata, stale, future and inconsistent times', () => {
  for (const patch of [
    { circularId: '46528' },
    { circularId: 0 },
    { circularId: 1e8 },
    { subject: '  ' },
    { subject: 'a\u202eb' },
    { subject: 'x'.repeat(513) },
    { createdOn: now + 301000, editedOn: undefined },
    { createdOn: now - 31 * 86400000 },
    { editedOn: edited.createdOn - 1 },
    { editedOn: now + 301000 },
    { version: 0 },
    { eventType: ['GRB', 5] },
    { eventId: ['GRB'] },
  ])
    expect(() => parseGcn(JSON.stringify([{ ...edited, ...patch }]), now)).toThrow()
  for (const rows of [[], [edited, edited], [null], {}, Array(11).fill(edited)]) {
    expect(() => parseGcn(JSON.stringify(rows), now)).toThrow()
  }
})

it('reads only the latest ten fixed-origin records and omits text and contacts from IPC', async () => {
  const ids = [45, 44, 43, 42, 40, 39, 38, 37, 36, 35]
  const get = vi.fn(async (url: string) => {
    if (url === archive + '.atom') return feed(ids)
    const circularId = Number(url.match(/(\d+)\.json$/)![1])
    return JSON.stringify({
      circularId,
      subject: 'Test',
      createdOn: now,
      body: 'omit',
      submitter: 'omit',
    })
  })
  const text = await fetchGcn(get)
  expect(get.mock.calls.flat()).toEqual([
    archive + '.atom',
    ...ids.map((id) => archive + '/' + id + '.json'),
  ])
  expect(text).not.toContain('omit')
  expect(parseGcn(text, now)).toHaveLength(10)
})

it('fails closed on broken links, duplicate IDs and mismatched records', async () => {
  const valid = feed([10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
  for (const xml of [
    valid.slice(0, -7),
    valid.replace(archive, 'https://example.org'),
    valid.replace('/10"', '/10?query"'),
    feed([10, 9, 9, 8, 7, 6, 5, 4, 3, 2]),
  ]) {
    const get = vi.fn(async () => xml)
    await expect(fetchGcn(get)).rejects.toThrow()
    expect(get).toHaveBeenCalledOnce()
  }
  const get = vi.fn(async (url: string) => (url.endsWith('.atom') ? valid : '{"circularId":1}'))
  await expect(fetchGcn(get)).rejects.toThrow('mismatch')
  expect(get).toHaveBeenCalledTimes(2)
})

it('ships ten dated Circulars and no bodies, contacts or inferred positions', () => {
  const snapshot: Snapshot = JSON.parse(readFileSync('public/events/gcn.json', 'utf8'))
  expect(snapshot.source).toBe('gcn')
  expect(snapshot.events).toHaveLength(10)
  expect(new Set(snapshot.events.map((e) => e.id)).size).toBe(10)
  for (const e of snapshot.events) {
    expect(e.id).toMatch(/^gcn:\d+$/)
    expect(e.source).toBe('gcn')
    expect(e.kind).toBe('circular')
    expect(e.at).toBeLessThanOrEqual(snapshot.fetchedAt)
    expect(e).not.toHaveProperty('target')
    expect(e).not.toHaveProperty('body')
    expect(e).not.toHaveProperty('submitter')
  }
})
