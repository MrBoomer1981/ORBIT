# Satellites and orbital debris

## What the scene displays

Each point represents a NORAD ID. The app computes positions locally from mean orbital elements. `satellite.epoch` holds the epoch of an object's elements and `catalog.updatedAt` holds the retrieval time for the pair of catalog files. Both are in UTC. GP inputs omit telemetry, current spacecraft attitude, and uncertainty estimates. The app stores `null` in `uncertaintyKm`.

The offline snapshot contains 27,289 unique IDs. The source is **USSPACECOM / Space-Track.org via CelesTrak**. The server returned HTTP 200 for both catalogs and a control query for the space stations group. The ISS (25544) had the same epoch in both samples, December 18, 2026 at 19:17:20.899104 UTC. [Offline snapshot](../public/data/).

| File                                    | GP request                 | Retrieved on December 19, 2026 (UTC) | Records |
| --------------------------------------- | -------------------------- | ------------------------------------ | ------: |
| [active.csv](../public/data/active.csv) | `GROUP=active&FORMAT=json` | 09:19:02                             |  16,954 |
| [debris.csv](../public/data/debris.csv) | `NAME=%20DEB&FORMAT=CSV`   | 09:20:06                             |  10,335 |

The JSON data was converted to CSV for the bundle. All 17 fields were retained and column names checked against the second table. Line endings were normalized to LF. The ` DEB` name filter covers a subset of debris. The UI classifies objects by name, so it can miss some categories. Refining the Other category requires SATCAT or authoritative lists by category. Operator associations are unavailable. [CelesTrak GP formats](https://celestrak.org/NORAD/documentation/gp-data-formats.php).

The Space-Track documentation section _Redistribution of Basic SSA Information_ permits redistribution of basic Space-Track data with attribution. The bundle includes the data attribution and satellite.js license. SupGP and other materials require separate review. [Space-Track documentation](https://www.space-track.org/documentation) · [Bundled notice](../public/data/NOTICE.txt).

## Algorithm

The entry point combines three independent components. [satellites.ts](../src/science/satellites.ts).

- The parser accepts TLE with checksum validation or OMM fields in CelesTrak JSON or CSV. It uses GP for newer six-digit IDs. The scientific calculations run through satellite.js 7.2.0 (MIT), independently of the renderer. [orbits.ts](../src/science/orbits.ts) · [satellite.js](https://shashwatak.github.io/satellite-js/).
- The catalog loader validates schema, element ranges, epoch, SGP4 initialization, and ISS presence. It deduplicates by NORAD ID and keeps the entry with the newest epoch. Indexing yields periodically to the UI. [catalog.ts](../src/science/catalog.ts).
- The worker initializes SGP4 once for the full array and returns one XYZ vector per object in a `Float64Array`. It transfers the buffer without copying. While a calculation is in progress, it queues only the most recently requested time. The selected object and trajectory can be calculated separately. [propagation.worker.ts](../src/science/propagation.worker.ts).

SGP4 uses WGS-72 constants. Apogee and perigee are mean-element altitude estimates relative to the model's equatorial radius. The period is 1,440 minutes divided by the mean motion in revolutions per day from GP. Velocity is in TEME kilometers per second. [WGS-72 and SGP4 constants](https://celestrak.org/software/tutorials/sgp4.php).

A rotation from TEME via GMST gives approximate Earth-fixed coordinates in kilometers. The model assumes UT1 ≈ UTC and omits polar motion. A precise ITRF implementation requires Earth orientation parameters (EOP). Geodetic latitude, east longitude, and altitude refer to the WGS84 ellipsoid. Each trajectory shows half an orbit on each side of the current time. Earth rotation is computed at each point's own time, so the path usually stays open in the Earth-fixed frame.

## Time and updates

- `dataType` distinguishes `Calculated` and `Predicted` relative to the system clock. When the time differs from the orbit epoch by more than 3.5 days, `stale=true` is set separately. The combined `status` gives priority to the `Stale` warning. The threshold follows CelesTrak's OLDEST convention. [GP documentation](https://celestrak.org/NORAD/documentation/gp-data-formats.php).
- Beyond ±14 days from the epoch, on predicted orbital decay, or on SGP4 error, a single-object query yields `null`. The batch result keeps three `NaN` values at the same index. The first release adopts this display window. Maneuvers and drag can degrade accuracy much sooner. Historical GP is outside the current catalog's coverage. Reproduce the original offline scene at 09:20 UTC on December 19, 2026.
- At launch the app reads the last validated snapshot from IndexedDB if it is newer than the bundle. A read error falls back to the bundled pair. The app validates both new files before writing them in one transaction. A drop in record count of more than 10% in one update indicates a potentially incomplete download and requires review. Network failures leave the current catalog in memory.
- For updates, `refreshSatellites` expects two CSV strings in order, `GROUP=active` then `NAME=%20DEB`. CelesTrak requires fetching a dataset at most once per GP update, at intervals of at least two hours. Retry limits apply in memory and through localStorage. Any HTTP status other than 200 should stop requests from the shell and report the error. Multiple workstations behind one IP require a shared cache. [CelesTrak usage policy](https://celestrak.org/usage-policy.php).

## Validation

After installing dependencies, run `npm test -- src/science` from the project root. Enable the performance benchmark with this command.

```sh
ORBIT_BENCH=1 npm test -- src/science --reporter=verbose --silent=false
```

The tests compare five states of NORAD 5 and 4632 against Vallado et al., AIAA 2006-6753, Appendices D and E. With the epoch offset passed directly, maximum differences from the printed TEME vectors were 6.82 × 10⁻⁹ km for position and 6.39 × 10⁻¹⁰ km/s for velocity. Using the public interface, with time rounded to milliseconds and an inverse rotation from the Earth-fixed frame, the position difference reached 3.58 m. These results validate the implementation against the reference vectors. [Satellite tests](../src/science/satellites.test.ts) · [Vallado reference](https://celestrak.org/publications/AIAA/2006-6753/AIAA-2006-6753-Rev1.pdf).

On Apple M4 with Node.js 24.14.0 and macOS 26.7.3, the benchmark used 10 warmup passes and 60 measured passes. A batch of 27,289 records took a median of 8.56 ms and a 95th-percentile time of 8.73 ms. The snapshot time yielded 27,146 valid positions. The benchmark includes SGP4, rotation into the Earth-fixed frame, and writing the buffer. Initial loading, worker transfers, GPU execution, and rendering are outside its scope.
