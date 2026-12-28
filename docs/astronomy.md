# Ephemerides, shadows, and stars

## Interface

The `src/astro` module runs locally, independent of Three.js. It accepts a UTC instant as a `Date` and returns double-precision values. In the Earth-fixed frame, X points through the equator and prime meridian, Y through the equator at 90° east, and Z through the north pole. The renderer converts these axes to its own coordinate system.

| Call                                    | Result                                                                                                                                                                                                                                  |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ephemeris(date)`                       | Geometric `sun` and `moon` vectors in ECEF, in kilometers from Earth's center. The unit vectors `starAxes` and `moonAxes` are columns of the matrices that transform EQJ and lunar coordinates to ECEF.                                 |
| `solarVisibility(observer, sun, moon?)` | Unobscured fraction of the solar disk on a scale from 0 to 1. Vectors are in ECEF kilometers. The first two arguments suffice for an observer on the Moon.                                                                              |
| `await loadStars(date)`                 | Stars sorted by ascending apparent magnitude. Returns HYG ID, V, B−V, EQJ direction, normalized velocity, years since J2000 and optional distance. If the catalog is unavailable, the module returns an empty array and logs a warning. |

## Calculation methods

- **Sun and Moon (Calculated).** Astronomy Engine 2.1.19 returns the heliocentric vector of Earth and the geocentric vector of the Moon in EQJ. Negating the Earth vector gives the simultaneous position of the Sun. The vectors omit light-time, aberration, and refraction corrections. Apparent positions require a separate calculation that accounts for the observer's location. [Astronomy Engine](https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md).
- **Time.** For dates from 1972 onward the module uses the IERS TAI−UTC table and the relation TT = TAI + 32.184 s. Forecasts use the last known offset. Earlier dates use the library's ΔT model. JavaScript `Date` cannot represent the leap second 23:59:60 itself. The library accepts TT directly. [IERS Bulletin C 72](https://hpiers.obspm.fr/iers/bul/bulc/Leap_Second.dat) · [TT definition](https://aa.usno.navy.mil/faq/TT).
- **Reference frames.** `Rotation_EQJ_EQD` applies precession and nutation to transform J2000 coordinates to the true equatorial frame of date. A rotation by minus Greenwich apparent sidereal time (GAST) gives approximate ECEF coordinates. The model assumes UT1 ≈ UTC and omits polar motion and EOP corrections. This limits terrestrial longitude accuracy and precludes precise ITRF alignment.
- **Lunar orientation.** `RotationAxis` returns the pole (α, δ) and the prime meridian angle W. The transformation matrix from the lunar frame to EQJ is Rz(90° + α) Rx(90° − δ) Rz(W). X points through the prime meridian on the lunar equator, Y through 90° east, and Z through the north pole.
- **Shadows.** The model uses the overlap area of angular disks, including penumbra and annular eclipses. It uses radii of 1,737.4 km for the Moon and 695,700 km for the Sun. For Earth's horizon it scales the Z axis of the WGS84 ellipsoid to form a sphere. It retains a circular solar disk and omits atmosphere, limb darkening, and terrain. If Earth and the Moon both partially obscure the Sun, it uses the larger of the two overlaps. This approximation serves the lighting model. Determining eclipse contact times requires higher precision. [Adopted radii](https://aa.usno.navy.mil/downloads/publications/Constants_2021.pdf).

## Offline validation

Run `npm test -- src/astro` from the project root. The reference values in `src/astro/astro.test.ts` were obtained on December 19, 2026 using NASA/JPL Horizons DE441. To reproduce the queries, select the Sun and Moon in turn (COMMAND 10 and 301) with these parameters. [Horizons manual](https://ssd.jpl.nasa.gov/horizons/manual.html) · [API documentation](https://ssd-api.jpl.nasa.gov/doc/horizons.html).

```text
format=text  OBJ_DATA=NO  MAKE_EPHEM=YES  EPHEM_TYPE=VECTORS
CENTER=500@399  TLIST=2451545.0,2460409.25,2461393.5  TIME_TYPE=UT
REF_PLANE=FRAME  REF_SYSTEM=ICRF  OUT_UNITS=KM-S
VEC_TABLE=1  VEC_CORR=NONE  CSV_FORMAT=YES
```

The responses reported API version 1.2. Both vectors are transformed from ECEF back to EQJ and compared with ICRF. The residual includes the small frame difference between EQJ and ICRF. The table shows the norm of the three-dimensional vector difference in kilometers and the angle between directions in arcseconds.

| UTC              |  Sun, km | Sun, ″ | Moon, km | Moon, ″ |
| ---------------- | -------: | -----: | -------: | ------: |
| 2000-01-01 12:00 | 2,178.22 |  0.972 |    10.71 |   0.215 |
| 2024-04-08 18:00 |   497.85 |  0.549 |    11.31 |   3.181 |
| 2026-12-19 00:00 |   640.45 |  0.697 |     9.36 |   0.994 |

Regression thresholds for this sample are 3,000 km for the Sun, 20 km for the Moon, and 5″ for both directions. The three epochs establish residuals at those times only. The inverse rotation removes the effect of the ECEF basis from this comparison. Separate checks cover the following cases.

- **April 8, 2024 eclipse path.** At 18:00 UTC, the expected eclipse is total at 20°19.2′ N, 108°45.8′ W, and partial at 31° N, 100° W. [NASA GSFC eclipse path](https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2024Apr08Tpath.html).
- **Lunar libration.** At three times in 2024, the test checks the point on the lunar surface where Earth's center is at zenith. The tolerance is 0.05° in latitude and longitude. [NASA SVS 5187](https://svs.gsfc.nasa.gov/5187).

The app and tests use local data. Automated reference updates must follow the SSD requirements for sequential requests, an identifying User-Agent with version and contact details, version checks, caching, and pauses after failures. SSD prohibits embedding API calls in websites. The API rules grant no commercial resale license for the ephemeris database. This test uses numerical reference samples only. Keep the Astronomy Engine copyright notice and MIT license in distributions. [SSD API rules](https://ssd-api.jpl.nasa.gov/) · [Astronomy Engine license](https://github.com/cosinekitty/astronomy/blob/master/LICENSE).

## Stellar positions

The atlas computes Gaia DR3 directions in ICRS from J2016.0 TCB and HYG directions in EQJ from J2000.0 TT. Camera pointing and stellar motion follow the simulation clock. [Gaia sample, motion and limits](stars.md).

### Bright stars

HYG 4.1 by David Nash / Astronexus combines data from Hipparcos, Yale, and Gliese. The derived subset includes attribution and is distributed under CC BY-SA 4.0. Commercial use is allowed subject to its terms, including attribution, identification of the license and changes, distribution of adaptations under the same terms, and no additional restrictions. [HYG 4.1](https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT) · [Bundled notice](../public/stars/NOTICE.txt) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The December 19, 2026 snapshot contains 28,495 records with V ≤ 7.6. In 88 records B−V is missing. The catalog is archival with epoch J2000.0. To regenerate `public/stars/hyg-v41.json`, exclude row 0 (the Sun), select `mag <= 7.6`, sort stably by `mag`, and write arrays `[id, mag, ci, x, y, z, vx, vy, vz]`. Use `null` for missing `ci`. For `hyg-names.json`, map each retained `id` with a nonempty `proper` field to its original name. The source CSV has SHA-256 `d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd`. [HYG v4.1 CSV](https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv).

At load time the module normalizes `r + v Δt`, with Δt in Julian years of TT since J2000.0. The renderer loads HYG once at J2000.0, stores normalized positions and scaled velocities and propagates them in the vertex shader on each frame. `starAxes` applies the shared rotation into the Earth-fixed frame. `hygPosition` computes readouts in double precision. HYG uses 100,000 pc as a placeholder for an unreliable distance and this field is excluded from output distances. Directions omit parallax and aberration. The catalog supplies brightness and B−V, which the renderer maps approximately to display color and point size. [HYG column definitions](https://github.com/astronexus/HYG-Database/blob/main/hyg/README.md).
