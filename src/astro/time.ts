import { AstroTime } from 'astronomy-engine'

// MJD effective dates of TAI - UTC = 10, 11, ..., 37 s.
// IERS Bulletin C 72, https://hpiers.obspm.fr/iers/bul/bulc/Leap_Second.dat
const leaps = [
  41317, 41499, 41683, 42048, 42413, 42778, 43144, 43509, 43874, 44239, 44786, 45151, 45516, 46247,
  47161, 47892, 48257, 48804, 49169, 49534, 50083, 50630, 51179, 53736, 54832, 56109, 57204, 57754,
]

export function astronomicalTime(date: Date): AstroTime {
  if (!Number.isFinite(date.getTime())) throw new RangeError('Invalid UTC date')
  const time = new AstroTime(date)
  // Keep UT1 ≈ UTC for Earth rotation. Use measured leap offsets for TT
  // without changing global ΔT state. Hold the last known offset in forecasts.
  const mjd = time.ut + 51544.5
  if (mjd >= 41317) {
    let i = leaps.length - 1
    while (i > 0 && mjd < leaps[i]!) i--
    time.tt = time.ut + (32.184 + 10 + i) / 86400
  }
  return time
}
