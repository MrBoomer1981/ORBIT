# Planets and Galilean moons

## Coordinates and data

The calculation module works offline, independently of Three.js, and extends the Earth, Sun, and Moon ephemerides. It takes a UTC instant. All coordinates refer to the same physical time and omit aberration, refraction, and light-time corrections. The module calculates positions anew for the requested date. Reference vectors are used only in tests. [Calculation module](../src/astro/planets.ts) · [Earth, Sun, and Moon ephemerides](astronomy.md).

| Call or field                                  | Purpose                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `planetStates(date, ephemeris(date).starAxes)` | Returns the seven planets excluding Earth and four moons of Jupiter. For each object, `position` is an ECEF vector in kilometers from Earth's center. The columns of `axes` are unit vectors in ECEF pointing through the prime meridian and 90° east meridian on the equator and through the north pole.                                                                  |
| `velocity`, `speed`                            | Velocity vector and its magnitude in km/s in EQJ, relative to the center of the Sun for planets and the center of Jupiter for its moons. The derivative in ECEF would also include Earth's daily rotation.                                                                                                                                                                 |
| `orbitPath(id, date, segments = 192)`          | Produces 3 to 16,384 segments over one mean sidereal period, starting on the given date. The result contains `segments + 1` positions in kilometers in the same EQJ basis, relative to the Sun or Jupiter. At render time, rotate the whole line with the current `starAxes` matrix and add the current center. Perturbations can leave a small gap between the endpoints. |
| `eclipticAxes`                                 | Columns of the transformation from the J2000 mean ecliptic to the J2000 mean equator. The third column gives the normal to the overview plane.                                                                                                                                                                                                                             |
| `planets[id]`                                  | Russian display name, NAIF ID, parent body, sidereal period in Earth days, mean radius, and three semiaxes in kilometers. Io and Europa have unequal equatorial semiaxes.                                                                                                                                                                                                  |

For planets, `HelioState` and `HelioVector` in Astronomy Engine 2.1.19 use truncated VSOP87 series. The module subtracts Earth's position from each heliocentric vector. For Io, Europa, Ganymede, and Callisto, `JupiterMoons` implements the L1 model based on the work of Duriez, Lainey, and Vienne. The module offsets each result by Jupiter's position. Calculations use double precision. The scene uses a common matrix for precession, nutation, and sidereal time to transform to ECEF. As in the original release, it assumes UT1 ≈ UTC and omits polar motion. [Astronomy Engine](https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md).

`RotationAxis` supplies the planetary axis parameters. The Galilean moons use IAU orientation coefficients from blocks 501–504 and arguments J3–J8 of NASA NAIF `pck00011.tpc`. The rotation model determines the longitude of the prime meridian and allows it to vary relative to Jupiter. The kernel also provides the three semiaxes. JPL publishes the mean radii. The displayed paths use periods from `PlanetOrbitalPeriod` and NASA NTRS Table 10. Body orientation and the registration of archival or reconstructed surface details have separate uncertainties. [NAIF kernel](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc) · [JPL planetary parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html) · [JPL satellite parameters](https://ssd.jpl.nasa.gov/sats/phys_par/) · [NASA NTRS Table 10](https://ntrs.nasa.gov/api/citations/19960034329/downloads/19960034329.pdf#page=41).

## Validation against JPL Horizons

The regression tests contain 36 reference vectors, each with three position and three velocity components. Responses came from NASA/JPL Horizons API v1.2 on December 19, 2026. Requests ran one at a time. To reproduce them, query codes 199, 299, 399, 499, 599, 699, 799, and 899 with center `500@10`, then codes 501–504 with center `500@599`. [Regression tests](../src/astro/planets.test.ts) · [Horizons API](https://ssd-api.jpl.nasa.gov/doc/horizons.html).

```text
format=json OBJ_DATA=NO MAKE_EPHEM=YES EPHEM_TYPE=VECTORS
TLIST='2451545.0,2460409.25,2461393.5' TIME_TYPE=UT
REF_PLANE=FRAME REF_SYSTEM=ICRF OUT_UNITS=KM-S
VEC_TABLE=2 VEC_CORR=NONE CSV_FORMAT=YES
```

The epochs are January 1, 2000 at 12:00 UTC, April 8, 2024 at 18:00 UTC, and December 19, 2026 at 00:00 UTC. Subtract the parent body's position from the geocentric position, transform the vector back from ECEF to EQJ, and compare it with ICRF. This procedure tests the relative geometry with Earth rotation removed by the inverse transform. A separate geocentric comparison uses the difference between JPL's planet and Earth vectors.

The table reports maxima across the three epochs. Planetary residuals are relative to the Sun and Galilean moon residuals are relative to Jupiter. Each column has its own maximum. Angular residual means the angle between directions. Position and velocity residuals are norms of vector differences.

| Body     | Position, km | Direction, ″ | Velocity, m/s |
| -------- | -----------: | -----------: | ------------: |
| Mercury  |     3,287.94 |        10.63 |         8.884 |
| Venus    |     3,764.40 |         7.15 |         1.183 |
| Mars     |     2,937.09 |         2.76 |         0.615 |
| Jupiter  |    28,231.13 |         6.43 |         1.436 |
| Saturn   |    85,116.67 |        10.21 |         1.695 |
| Uranus   |   180,354.52 |        12.48 |         0.933 |
| Neptune  |   342,709.53 |        15.16 |         1.947 |
| Io       |       172.59 |        84.05 |         6.732 |
| Europa   |       119.42 |        34.73 |         2.440 |
| Ganymede |       242.48 |        46.60 |         1.554 |
| Callisto |       550.36 |        56.84 |         1.621 |

Earth is the origin. A separate check compares the first point on its heliocentric path. The maximum Earth position residual for this sample is 2,178.22 km. In an Earth-centered frame, a Galilean moon's position also inherits Jupiter's position error.

The thresholds for planets are one ten-thousandth of the reference radius vector's length and 20″. For the Galilean moons they are 650 km and 95″. The velocity-vector residual threshold is 10 m/s. These are regression thresholds for this version and sample. Precise close approaches, eclipse contacts, and navigation require high-precision ephemerides covering the relevant interval.

## Independent orientation check

CSPICE N0067 and SpiceyPy 8.4.0 provided an independent check of all 33 axes at 00:00 UTC on December 19, 2026. The check used `pxform` from the IAU_MERCURY through IAU_CALLISTO frames to J2000 and loaded the `pck00011.tpc` and `naif0012.tls` kernels. The following example recovers the reference matrix columns for Io. [CSPICE pxform](https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/cspice/pxform_c.html) · [PCK](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc) · [LSK](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/lsk/naif0012.tls).

```python
import spiceypy as spice

spice.furnsh("pck00011.tpc")
spice.furnsh("naif0012.tls")
et = spice.utc2et("2026-12-19T00:00:00")
reference = spice.pxform("IAU_IO", "J2000", et).T.tolist()
```

The largest angular residual was 0.01662″ on Jupiter's equatorial axes. The regression threshold is 0.1″. The app uses TT and the reference uses TDB ephemeris time. On spinning bodies even a millisecond of difference shifts the meridian.

## Running the tests

Run this command from the project root to repeat the checks offline with the bundled reference values.

```sh
ORBIT_PLANET_RESIDUALS=1 npm test -- src/astro/planets.test.ts --reporter=verbose --silent=false
```

The first three groups list the name and residuals in kilometers, arcseconds, and meters per second. The last group lists three angular residuals for axes X, Y, and Z. The eight tests also check axis orthonormality and direction, the ecliptic plane, sampling parameters, and alignment of the first orbit point with the current position.
