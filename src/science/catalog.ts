import { GP_HEADER, satelliteFromOmm, type Satellite } from './orbits'

export interface Catalog {
  satellites: Satellite[]
  updatedAt: string
  origin: 'bundled' | 'cache' | 'network'
}

interface Snapshot {
  updatedAt: string
  files: string[]
}

const BUNDLED_AT = '2026-12-19T09:20:06.000Z'
const COOLDOWN_KEY = 'orbit:celestrak:last-attempt'
export const GP_INTERVAL_MS = 2 * 60 * 60 * 1000

// Yield during indexing, so even the initial load does not monopolize the renderer.
async function yieldToBrowser() {
  const scheduler = (globalThis as { scheduler?: { yield(): Promise<void> } }).scheduler
  if (scheduler?.yield) await scheduler.yield()
  else await new Promise((resolve) => setTimeout(resolve, 0))
}

export async function parseCatalog(files: unknown): Promise<Satellite[]> {
  if (!Array.isArray(files) || files.length !== 2 || !files.every((x) => typeof x === 'string')) {
    throw new Error('Ожидались две таблицы GP')
  }
  const satellites = new Map<number, Satellite>()
  let start = performance.now()
  for (const csv of files as string[]) {
    const rows = csv.trim().split(/\r?\n/)
    if (rows[0] !== GP_HEADER || rows.length < 2) throw new Error('Неожиданный формат CelesTrak GP')
    for (let i = 1; i < rows.length; i++) {
      const satellite = satelliteFromOmm(rows[i], 'USSPACECOM / CelesTrak GP')
      const previous = satellites.get(satellite.id)
      if (!previous || satellite.epoch > previous.epoch) satellites.set(satellite.id, satellite)
      if (i % 128 === 0 && performance.now() - start > 5) {
        await yieldToBrowser()
        start = performance.now()
      }
    }
  }
  if (!satellites.has(25544)) throw new Error('В таблице GP отсутствует МКС')
  return Array.from(satellites.values())
}

// Store the pair atomically. Never replace a working snapshot with half an update.
function snapshotCache(save?: Snapshot): Promise<Snapshot | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('orbit-gp', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('snapshots')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('snapshots', save ? 'readwrite' : 'readonly')
      const store = tx.objectStore('snapshots')
      const request = save ? store.put(save, 'latest') : store.get('latest')
      tx.oncomplete = () => resolve(save ?? request.result)
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })
}

export async function loadSatellites(): Promise<Catalog> {
  try {
    const cache = await snapshotCache()
    if (cache && Date.parse(cache.updatedAt) > Date.parse(BUNDLED_AT)) {
      return { satellites: await parseCatalog(cache.files), updatedAt: cache.updatedAt, origin: 'cache' }
    }
  } catch {
    // A corrupt snapshot or restricted browser storage must not block offline use.
  }
  const files = await Promise.all(
    ['active.csv', 'debris.csv'].map(async (filename) => {
      const response = await fetch(import.meta.env.BASE_URL + 'data/' + filename)
      if (!response.ok) throw new Error('Не удалось загрузить ' + filename)
      return response.text()
    }),
  )
  return { satellites: await parseCatalog(files), updatedAt: BUNDLED_AT, origin: 'bundled' }
}

let lastAttempt = 0

export async function refreshSatellites(
  current: Catalog,
  fetcher: () => Promise<unknown>,
): Promise<Catalog> {
  const now = Date.now()
  try {
    const persisted = Number(localStorage.getItem(COOLDOWN_KEY))
    if (Number.isFinite(persisted)) lastAttempt = Math.max(lastAttempt, persisted)
  } catch {
    /* In-memory limit still applies without local storage. */
  }
  if (now - Math.max(lastAttempt, Date.parse(current.updatedAt)) < GP_INTERVAL_MS) return current
  lastAttempt = now
  try {
    localStorage.setItem(COOLDOWN_KEY, String(now))
  } catch {
    /* See above. */
  }

  const files = await fetcher()
  const satellites = await parseCatalog(files)
  if (satellites.length < current.satellites.length * 0.9) {
    throw new Error('Каталог CelesTrak выглядит неполным. Сохранены предыдущие данные.')
  }
  const updatedAt = new Date().toISOString()
  try {
    await snapshotCache({ files: files as string[], updatedAt })
  } catch {
    console.warn('Не удалось сохранить каталог для следующего запуска')
  }
  return { satellites, updatedAt, origin: 'network' }
}
