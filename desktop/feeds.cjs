const { fetchGcn } = require('./gcn.cjs')

const flares = 'https://services.swpc.noaa.gov/json/goes/primary/xray-flares-7-day.json'
const minimum = { noaa: 450000, gcn: 1800000 }

function retryAt(value, now) {
  if (!value) return 0
  const t = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value)
  return Number.isSafeInteger(t) && t <= 8640000000000000 ? t : 0
}

async function body(response) {
  const max = 1024 * 1024
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let text = '',
    size = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return text + decoder.decode()
    if ((size += value.length) > max) {
      await reader.cancel()
      throw Error('Oversized event response')
    }
    text += decoder.decode(value, { stream: true })
  }
}

function transport(fetch) {
  const next = new Map()
  return async (source) => {
    if (source !== 'noaa' && source !== 'gcn') throw Error('Unknown source')
    const now = Date.now()
    if (now < next.get(source)) return { error: 'limited', retryAt: next.get(source) }
    next.set(source, now + minimum[source])
    const signal = AbortSignal.timeout(35000)
    let error = 'connection'
    const get = async (url) => {
      const res = await fetch(url, { redirect: 'error', credentials: 'omit', cache: 'no-store', signal })
      if (res.status !== 200) {
        const wait = retryAt(res.headers.get('Retry-After'), Date.now())
        // Back off on missing, retired or access-restricted products.
        const pause = [401, 403, 404, 410].includes(res.status) ? Date.now() + 86400000 : 0
        next.set(source, Math.max(next.get(source), wait, pause))
        error = res.status === 429 ? 'limited' : 'http'
        await res.body?.cancel()
        throw Error('Event request rejected')
      }
      return body(res)
    }
    try {
      return { text: source === 'noaa' ? await get(flares) : await fetchGcn(get) }
    } catch {
      return { error, retryAt: next.get(source) }
    }
  }
}

module.exports = { transport }
