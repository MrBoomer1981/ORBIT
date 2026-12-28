// Refresh the bundled flare sample on a machine with Node.js 24.
import { mkdir, writeFile } from 'node:fs/promises'
import { parseNoaa } from '../src/monitor/noaa.ts'

const response = await fetch('https://services.swpc.noaa.gov/json/goes/primary/xray-flares-7-day.json', {
  redirect: 'error',
  signal: AbortSignal.timeout(25000),
})
if (response.status !== 200) throw Error('SWPC HTTP ' + response.status)
const text = await response.text()
const fetchedAt = Date.now()
const events = parseNoaa(text, fetchedAt)
const snapshot = { source: 'noaa', fetchedAt, events }
const output = new URL('../public/events/noaa.json', import.meta.url)
await mkdir(new URL('./', output), { recursive: true })
await writeFile(output, JSON.stringify(snapshot, null, 2) + '\n')
console.log(new Date(fetchedAt).toISOString(), response.headers.get('last-modified'), events.length)
