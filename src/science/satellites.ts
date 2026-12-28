import type { Satellite } from './orbits'

export { loadSatellites, refreshSatellites, GP_INTERVAL_MS, type Catalog } from './catalog'
export {
  satelliteState,
  satelliteOrbit,
  satelliteFromTle,
  satelliteFromOmm,
  type Vec3,
  type Satellite,
  type SatelliteState,
} from './orbits'

/** One request in flight. Skip superseded times when the simulation is scrubbed. */
export function createPropagationWorker(
  satellites: Satellite[],
  onResult: (positions: Float64Array, unixMs: number) => void,
) {
  const worker = new Worker(new URL('./propagation.worker.ts', import.meta.url), { type: 'module' })
  worker.postMessage(satellites.map((s) => s.elements))
  let busy = false
  let disposed = false
  let pending: number | undefined
  function update(unixMs: number) {
    if (disposed || !Number.isFinite(unixMs)) return
    if (busy) pending = unixMs
    else {
      busy = true
      worker.postMessage(unixMs)
    }
  }
  worker.onmessage = ({ data }: MessageEvent<{ positions: Float64Array; unixMs: number }>) => {
    if (disposed) return
    busy = false
    if (pending !== undefined && pending !== data.unixMs) update(pending)
    pending = undefined
    onResult(data.positions, data.unixMs)
  }
  return {
    update,
    dispose() {
      disposed = true
      worker.terminate()
    },
  }
}
