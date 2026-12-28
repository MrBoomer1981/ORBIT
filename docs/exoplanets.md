# Nearby planetary systems

The [local snapshot](../src/astro/exoplanets.ts) was checked on 2026-12-28. Measurements, uncertainties and citations ship with the application. No network request is needed to view the data. Stellar positions and distances still come from the [J2016.0 neighborhood](stars.md).

| System         | Component   | Neighborhood ID            | Confirmed planets | Planet IDs in ORBIT               |
| -------------- | ----------- | -------------------------- | ----------------: | --------------------------------- |
| Alpha Centauri | A           | `hyg-71456`                |                 0 | —                                 |
| Alpha Centauri | B           | `hyg-71453`                |                 0 | —                                 |
| Alpha Centauri | Proxima Cen | `gaia-5853498713190525696` |                 2 | `proxima-d`, `proxima-b`          |
| TRAPPIST-1     | TRAPPIST-1  | `gaia-2635476908753563008` |                 7 | `trappist-b` through `trappist-h` |

The [NASA Exoplanet Archive overview of Alpha Centauri](https://exoplanetarchive.ipac.caltech.edu/overview/Proxima%20Cen) lists Proxima Cen c and alf Cen A b as candidates and alf Cen B b as a false positive. Both confirmed planets orbit Proxima. The [TRAPPIST-1 overview](https://exoplanetarchive.ipac.caltech.edu/overview/TRAPPIST-1) lists seven confirmed transiting planets. Component counts come from the host links. The system count is their sum. Zero refers to confirmed detections at the snapshot date. Stars outside this table have unknown coverage.

## Measurements and interpretation

- **A and B.** The stellar masses, radii and bolometric luminosities follow [Akeson et al. (2021), Table 8](https://doi.org/10.3847/1538-3881/abfaff). Effective temperatures and spectral types follow [Kervella et al. (2017), Table 5 and abstract](https://doi.org/10.1051/0004-6361/201629505). The dedicated measurements include uncertainties for both components. The Archive overview also lists older solutions.
- **Proxima.** The stellar and orbital data follow the Archive's default solution from [Suárez Mascareño et al. (2025)](https://doi.org/10.1051/0004-6361/202553728). The radial velocity measurements constrain the projected mass `M sin i`, a minimum mass. The radii in the composite table are [calculated from a mass–radius relation](https://exoplanetarchive.ipac.caltech.edu/docs/pscp_calc.html) and are omitted. Discovery years follow the Archive, which credits the confirmation of d in 2025.
- **TRAPPIST-1.** The spectral type comes from the composite table. [Agol et al. (2021), Tables 6 and 7](https://doi.org/10.3847/PSJ/abd022) give stellar parameters, planet radii and dynamical masses from a combined analysis of transits and their timing. For TRAPPIST-1 e the Archive lists an uncertainty of 0.00250 au on the semimajor axis. ORBIT uses the paper's value of 0.00025 au, obtained from (2.925 ± 0.025) × 10⁻² au.

Stellar mass, radius and luminosity use solar units. Luminosity is linear, taken from the publications to avoid rounding in the Archive's logarithmic column. Temperature is in kelvin. Planetary mass and radius use Earth units. The orbital period is in days and the semimajor axis in astronomical units. Both error offsets are stored as positive magnitudes. Some transit radii have asymmetric errors.

The orbital diagrams use semimajor axes as circle radii. The display plane and planet phases are illustrative. No observing epoch, conjunction, surface features or true line of sight can be inferred from them. Proxima's planets have point markers. The seven TRAPPIST-1 planets have neutral spherical models scaled by the measured radii.

## Comparisons

The solid disk denotes the selected object. A dashed circle marks the radius of the Sun or Earth on the same linear scale. The reference tick on the bars indicates 100%. The temperature comparison uses the [IAU nominal solar effective temperature](https://iauarchive.eso.org/static/resolutions/IAU2015_English.pdf#page=7) of 5,772 K. The planet period comparison uses the [JPL sidereal year](https://ssd.jpl.nasa.gov/astro_par.html) of 365.25636 days. When a planetary radius is missing, the semimajor axis is compared with 1 au instead. All graph labels are rounded. The Data tab retains the values and uncertainties in this snapshot.

## Rechecking the snapshot

Use the [Archive TAP service](https://exoplanetarchive.ipac.caltech.edu/TAP/sync) and its [column definitions](https://exoplanetarchive.ipac.caltech.edu/docs/API_PS_columns.html). The default flag selects one reference per confirmed planet.

```sql
SELECT hostname, pl_name, gaia_dr3_id, sy_pnum, discoverymethod, disc_year,
       pl_bmassprov, st_spectype, pl_refname, st_refname,
       pl_orbper, pl_orbpererr1, pl_orbpererr2,
       pl_orbsmax, pl_orbsmaxerr1, pl_orbsmaxerr2,
       pl_rade, pl_radeerr1, pl_radeerr2,
       pl_bmasse, pl_bmasseerr1, pl_bmasseerr2,
       st_mass, st_masserr1, st_masserr2, st_rad, st_raderr1, st_raderr2,
       st_teff, st_tefferr1, st_tefferr2, st_lum, st_lumerr1, st_lumerr2
FROM ps
WHERE hostname IN ('TRAPPIST-1', 'Proxima Cen', 'alf Cen A', 'alf Cen B')
  AND default_flag = 1
ORDER BY pl_name
```

Cross-check the same hosts in `pscomppars` using `gaia_dr3_id`, `pl_name`, `st_spectype`, `pl_bmassprov` and `pl_rade_reflink`. Keep Gaia identifiers as strings. Check the disposition of candidates separately in the system overviews. Each system's `sy_pnum` is repeated across rows and must be counted only once.

ORBIT uses the NASA Exoplanet Archive operated by Caltech for NASA's Exoplanet Exploration Program. [Christiansen et al. (2025)](https://doi.org/10.3847/PSJ/ade3c2) describe the service. See the [Archive acknowledgment for publications](https://exoplanetarchive.ipac.caltech.edu/docs/acknowledge.html).
