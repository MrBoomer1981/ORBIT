import { initRecord, propagateBatch, type Elements } from './orbits'

let records: ReturnType<typeof initRecord>[] = []
self.onmessage = ({ data }: MessageEvent<Elements[] | number>) => {
  if (Array.isArray(data)) {
    records = data.map(initRecord)
    return
  }
  const positions = propagateBatch(records, data)
  self.postMessage({ positions, unixMs: data }, { transfer: [positions.buffer] })
}
