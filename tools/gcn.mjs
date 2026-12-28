// Run with Node 24 from the repository root.
import { readFile, writeFile } from 'node:fs/promises'
import { fetchGcn } from '../desktop/gcn.cjs'
import { parseGcn } from '../src/monitor/gcn.ts'

const text = await fetchGcn(async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'error' })
  if (response.status !== 200) throw Error(url + ' returned HTTP ' + response.status)
  return response.text()
})
const fetchedAt = Date.now()
const events = parseGcn(text, fetchedAt)
const snapshot = { source: 'gcn', fetchedAt, events }
// Keep one earlier acquisition for offline edition history. Never nest prior archives.
try {
  const prior = JSON.parse(await readFile('public/events/gcn.json', 'utf8'))
  if (prior.source === 'gcn' && prior.fetchedAt < fetchedAt && Array.isArray(prior.events))
    snapshot.previous = { source: prior.source, fetchedAt: prior.fetchedAt, events: prior.events }
} catch (e) {
  if (e.code !== 'ENOENT') throw e
}
await writeFile('public/events/gcn.json', JSON.stringify(snapshot, null, 2) + '\n')
console.log(
  events.map((event) => event.id),
  new Date(fetchedAt).toISOString(),
)
