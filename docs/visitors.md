# Small bodies, Ceres, and interplanetary spacecraft

ORBIT 0.2 bundles seven heliocentric trajectories obtained from NASA/JPL Solar System Dynamics Horizons on December 19, 2026. The values were extracted from Horizons tables, downsampled, and rounded for local interpolation. JPL SSD treats the data as public domain and requests attribution and disclosure of changes. NASA, Caltech, and JPL are credited as sources only. [Horizons](https://ssd.jpl.nasa.gov/horizons/) · [JPL SSD FAQ](https://ssd.jpl.nasa.gov/faq.html).

## Coverage

Six trajectories start on January 1, 2024. New Horizons starts on June 9, 2024. All seven end on January 4, 2034. Both endpoints are included at 00:00 UTC. Outside this interval, `visitorState` returns `undefined`. Paths are open and cover only the included dates. For Halley's Comet and the distant spacecraft these are short segments of their trajectories.

| Object                      | App ID      | COMMAND                 | Horizons solution        | Bundled sampling interval, days |
| --------------------------- | ----------- | ----------------------- | ------------------------ | ------------------------------: |
| Ceres                       | ceres       | `1;`                    | JPL#48                   |                               8 |
| Vesta                       | vesta       | `4;`                    | JPL#36                   |                               8 |
| Eros                        | eros        | `433;`                  | JPL#659                  |                               4 |
| Halley's Comet              | halley      | `DES=1P; NOFRAG; CAP;`  | JPL#75                   |                               8 |
| Comet Churyumov–Gerasimenko | churyumov   | `DES=67P; NOFRAG; CAP;` | JPL#K284/1               |                               4 |
| Voyager 1                   | voyager1    | `-31`                   | Voyager_1_ST+refit2022_m |                               8 |
| New Horizons                | newhorizons | `-98`                   | NH_merged                |                               8 |

## Limitations

Horizons' spacecraft trajectories combine reconstruction and forecasting. ORBIT uses positions from these solutions. This source supplies neither direct telemetry nor spacecraft attitude. A table may be retrieved years after the last observation on which its solution is based. [Horizons manual](https://ssd.jpl.nasa.gov/horizons/manual.html).

- **Voyager 1.** The header for `-31` identifies a 2022 model based on measurements from 1981–1992. The entire ORBIT interval falls within the forecast portion. For January 1, 2030, JPL gives geocentric directional uncertainties of ±1.701″ in right ascension and ±1.535″ in declination. These apply at that epoch only.
- **New Horizons.** The header for `-98` indicates that measurements through July 20, 2026 were incorporated. Two forecast models meet on June 5, 2024 at 05:58 TDB. The initial evaluation found an interpolation discrepancy of about 12.7 km across that boundary. The bundled trajectory starts at the first full sample in the new model. Recheck transition dates in the trajectory description whenever the source is updated.
- **Comets.** CAP selects the latest available solution for the perihelion passage before the query date. Solutions are revised for reasons including outgassing. The data retains the identifiers of the selected solutions.
- **Reference frame.** Geometric positions are in ICRF and omit light-time and aberration. The calculations treat ICRF and EQJ axes as coincident. The camera and positions share the Sun position from Astronomy Engine. Geocentric results inherit the Earth–Sun model's error, and the ECEF transform assumes UT1 ≈ UTC. The tests below measure heliocentric interpolation error. Physical position uncertainty depends on the underlying solution. [Earth–Sun model](astronomy.md).

## Reproducing the data and tests

The preparation script supports macOS and Linux with Python 3.11 or later. It fixes the Horizons API parameters in code. The source responses used version 1.2. The query options `EPHEM_TYPE=VECTORS`, `CENTER=500@10`, `VEC_TABLE=2`, `VEC_CORR=NONE`, `REF_SYSTEM=ICRF`, `REF_PLANE=FRAME`, `OUT_UNITS=KM-S`, and `TIME_TYPE=UT` specify heliocentric positions and velocities. UT corresponds to UTC for these dates. Future leap seconds are unknown. [Preparation script](../tools/horizons.py) · [Horizons API](https://ssd-api.jpl.nasa.gov/doc/horizons.html).

```sh
python3 tools/horizons.py
ORBIT_BENCH=1 npm test -- src/astro/visitors.test.ts --silent=false
```

The script can regenerate the data offline from saved responses in `.qa/visitors-*.json`. To download the data from scratch, set `ORBIT_CONTACT` to a valid public contact for the person responsible for the download. JPL requires client identification, request limits, and caching. The script sends sequential requests and stops on errors. The running app uses the local copy. A fresh download can return revised solutions. [JPL API rules](https://ssd-api.jpl.nasa.gov/).

1. The source download uses half the bundled sampling interval. The bundle keeps every other sample, rounding positions to 1 m and velocities to 1 μm/s. `updatedAt` stores each table's retrieval time. [Bundled tables](../src/astro/fixtures/visitors.json).
2. Within each interval, Hermite interpolation uses both bounding samples and one neighboring sample. A fifth-degree polynomial matches positions and velocities at all three points. Analytic differentiation gives velocity. The renderer subdivides segments based on curvature. The target deviation of the chord from the arc at its midpoint is approximately 250 km under constant acceleration. Subdivision affects only the drawn line. [Interpolation code](../src/astro/visitors.ts).
3. The tests compare heliocentric positions and velocities with 4,093 withheld interval midpoints at source precision. They also check both bounds, rejection of out-of-range dates, and transformation to ECEF. [Tests](../src/astro/visitors.test.ts) · [Reference midpoints](../src/astro/fixtures/visitors-reference.json).

| Object         | Reference points | Largest position residual, m | Largest velocity residual, mm/s |
| -------------- | ---------------: | ---------------------------: | ------------------------------: |
| Ceres          |              457 |                         3.45 |                          0.0133 |
| Vesta          |              457 |                         4.26 |                          0.0159 |
| Eros           |              914 |                        10.18 |                          0.0465 |
| Halley's Comet |              457 |                         2.91 |                          0.0065 |
| 67P            |              914 |                        23.32 |                          0.0909 |
| Voyager 1      |              457 |                         3.15 |                          0.0123 |
| New Horizons   |              437 |                        82.93 |                          0.4614 |

These residuals apply to the fixed comparison sample. Navigation accuracy and errors at unsampled times require separate evaluation.
