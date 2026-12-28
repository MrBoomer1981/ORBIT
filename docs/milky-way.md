# Milky Way reconstruction

The atlas combines [catalog positions](stars.md) with an illustrative model of the Galaxy. The catalog sample favors nearby and bright stars and includes a targeted field around the Pleiades. Counting these sources would give a misleading map of Galactic density. The reconstruction has its own distribution. Its luminous regions and dark lanes have no catalog IDs.

## One frame for the stars and the disk

The [coordinate helpers](../src/astro/galactic-frame.ts) use a right-handed Galactocentric frame in parsecs. The origin is the model center. The Sun is at (−8,200, 0, 0). The positive X axis points from the Sun toward Galactic longitude 0°, Y toward 90° in the plane and Z toward the north Galactic pole.

The atlas rounds the distance from the Sun to the center to 8.2 kpc. The GRAVITY Collaboration measured 8,178 pc from the orbit of S2, with statistical and systematic uncertainties of 13 and 22 pc. [GRAVITY Collaboration (2019)](https://arxiv.org/abs/1904.05721).

For orientation, the model puts the Sun in the midplane and the center on the zero-longitude, zero-latitude ray. This approximation omits the Sun's height and the small angular offset of Sagittarius A* from that ray. [Reid et al. (2019), §6](https://arxiv.org/pdf/1910.03357#page=19) · [Sagittarius A* sky locator check](../src/ui/sky-locator.test.ts).

`galacticToLocal` subtracts the solar position, rotates the offset into the J2000 equatorial frame and expresses it in the renderer's (x, z, −y) convention. `localToGalactic` reverses these steps. Both keep the input unit of parsecs. Directions use the rotation alone. The same sky rotation then carries both the catalog and the disk into the Earth-fixed scene.

The rotation uses Astronomy Engine's `Rotation_GAL_EQJ`, the inverse of the [classic sky locator](../src/ui/sky-locator.ts) transform. Astronomy Engine derives its matrix from the historical Galactic axes. Gaia uses the Hipparcos convention for ICRS. The [alignment check](../src/astro/galactic-frame.test.ts) allows 10 arcseconds between the two definitions for the center and pole. [Astronomy Engine matrix derivation](https://github.com/cosinekitty/astronomy/blob/master/demo/python/galeqj_matrix.py) · [Gaia DR3, §4.1.7, Eq. 4.62](https://gea.esac.esa.int/archive/documentation/GDR3/Data_processing/chap_cu3ast/sec_cu3ast_intro/ssec_cu3ast_intro_tansforms.html).

## Observational references

These measurements guide the illustration. They describe different stellar populations and tracers. The atlas makes no inference about the luminosity, mass or extinction at a particular location.

- **Spiral arms.** Maser parallaxes trace four large arms in regions of massive star formation. Their fitted segments have a length-weighted mean pitch near 10°. The Local Arm occupies a shorter arc between Sagittarius and Perseus. In the published model its measured azimuth range is −8° to +34°, with pitch 11.4° and radius 8.26 kpc at +9°. In atlas coordinates the paper's azimuth is `atan2(y, −x)`, increasing clockwise from the direction of the Sun as seen from Galactic north. Far-side connections and extensions beyond the measured arcs remain uncertain. [Reid et al. (2019), §§3 and 8, Table 2](https://arxiv.org/pdf/1910.03357#page=43).
- **Bar and bulge.** Counts of red clump giants favor a long bar extending about 5 kpc on either side of the center. Its near end points about 28–33° from the line to the Sun toward positive Y. Its central region is thicker and box-shaped. [Wegg, Gerhard & Portail (2015)](https://arxiv.org/abs/1504.01401).
- **Disk.** An SDSS star-count model gives a thin-disk radial scale length of 2.6 kpc and a vertical scale height of 300 pc. The outer fade in the atlas is a rendering boundary. Spectroscopic surveys find disk stars even beyond 25 kpc. [Jurić et al. (2008)](https://arxiv.org/abs/astro-ph/0510520) · [López-Corredoira et al. (2018)](https://arxiv.org/abs/1804.03064).
- **Dust.** Infrared models include a diffuse disk, spiral structure and local dust. The dark features in ORBIT are illustrative and cannot predict obscuration along a line of sight. [Drimmel & Spergel (2001)](https://arxiv.org/abs/astro-ph/0101259).

## Rendering the reconstruction

Run `node tools/prepare-milky-way.mjs` to rebuild the [offline model](../public/galaxy/model.bin.gz). The [generator](../tools/prepare-milky-way.mjs) uses a fixed random seed and no catalog rows or external imagery. It places four logarithmic spirals at approximate crossings of 4.45, 5.42, 6.87 and 10.07 kpc along the axis toward the Sun. They use illustrative pitches of 12°, 12°, 12° and 11°. The shorter Local Arm uses the separate geometry given above. The placement of individual knots, gaps, lanes and tracers is synthetic.

A square grid of 2,048 × 2,048 cells spans 36 kpc. Each cell has four 8-bit channels encoding the square roots of relative disk light, young stellar light, dust opacity and central light. These are display weights. A 6.55 kpc radial falloff makes the low-density disk legible, with a soft outer cutoff by 17.8 kpc. The central component includes an elongated bar at 30°. After the grid, 220,000 eight-byte records store three signed 16-bit coordinates in parsecs, a color index and a brightness byte. Its high bit marks the 25,000 tracers sampled more densely near the Sun.

The [renderer](../src/render/milky-way.ts) intersects each viewing ray with the model volume. It samples 48 layers along that ray, applying different vertical profiles to the four channels and attenuating light behind dust. The thinner dust layer is easiest to see in the [edge-on view](screens/galaxy-edge.png). The volume pass uses up to about one million pixels. The cache reuses that pass when pose and projection stay fixed. The 3D tracers render separately, with less foreground crowding near the disk plane. Tracers have no names or hit targets.

## Navigation

The reconstructed layer fades in over camera ranges of 45–350 pc. The [measured sample](stars.md) uses camera distance to the Sun for its own level of detail. Individual sources fade over 100–340 pc while 128 navigation groups appear over 160–340 pc and fade over 360–840 pc. The current stellar target stays visible. Selecting a ring frames a real member close to its group's center. From the wide view the Sun label opens the neighborhood at 35 pc. Selecting a catalog entry by name or ID still leaves the camera in place.

For Solar System and stellar targets the camera pivot shifts toward the Galactic center between 3,500 and 40,000 pc of range. In 0.11.0 [distant markers](deep-space.md) can delay that shift to keep the Sun and target in the same frame. The start range is five times the pivot’s distance from the Sun, clamped to 3,500–35,000 pc. The end range is three times the start range, clamped to 40,000–64,000 pc. This shift is a smooth function of log range applied after computing the local pivot. Reversing the wheel restores the same sequence of centers for a given anchor. At 64,000 pc the complete disk fits in the frame. The **Galaxy** shortcut sets an oblique orientation. **Face-on** looks down from Galactic north. **Edge-on** puts the eye in the disk and keeps Galactic north up. Manual zoom retains the current orientation.
