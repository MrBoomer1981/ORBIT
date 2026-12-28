# Stellar atlas

## Spatial atlas 0.10.0

The default [entry point](../src/start.ts) opens a separate spatial workspace. The measured neighborhood contains 33,188 catalog sources within 100 pc of the Sun at J2016.0. Wider views progressively reveal a separate [illustration of the Galaxy](milky-way.md). The number of points in the local sample has no role in the Galactic density model.

| Solar distance         | Gaia DR3 | HYG v4.1 | Combined |
| ---------------------- | -------: | -------: | -------: |
| Up to 20 pc            |    2,328 |      358 |    2,686 |
| Over 20 through 100 pc |   23,406 |    7,096 |   30,502 |
| Total                  |   25,734 |    7,454 |   33,188 |

- Gaia requires parallax ≥ 10 mas and at least ten times its positive formal standard error. The inner 20 pc correspond to parallax ≥ 50 mas. Inverse-parallax distances omit zero-point and binary orbit corrections. Beyond 20 pc the all-sky selection is strongly biased toward bright stars. The deeper Pleiades field also includes foreground sources.
- HYG positions use the J2000.0 Cartesian vector plus 16 years of tabulated velocity. Sentinel distances are excluded. Individual uncertainties are unavailable. The input Gaia selection already excludes angular matches with HYG as described below. Unique IDs do not guarantee that each record represents a separate physical component.

### Regeneration and loading

Run `node tools/prepare-neighborhood.mjs` after refreshing either packaged catalog. The [generator](../tools/prepare-neighborhood.mjs) preserves the [20 pc core](../public/stars/neighborhood.json) and writes the outer shell to [neighborhood](../public/stars/neighborhood/). It also extracts the [264 HYG proper names](../src/astro/hyg-spatial-names.json) within range. Gaia and HYG remain separately credited sections in every table. See the [adaptation notice](../public/stars/neighborhood/NOTICE.txt).

The [loader](../src/astro/neighborhood.ts) reads the core, the outer index and tile 0 at startup. IDs, double-precision positions and apparent magnitudes remain available for search, favorites and camera pivots at every zoom level. The render layer can load additional points by camera location without changing a selected target's coordinates.

- Binary tables start with the ASCII signature `N100`, a 32-bit Gaia count and a 32-bit total count. All numeric fields use little-endian order. Gaia rows precede HYG rows. Each row begins with the catalog's unsigned 64-bit identifier.
- Each 40-byte record in `index.bin` includes the Cartesian equatorial position in parsecs (three binary64 values), G or V (binary32) and the unsigned 32-bit tile number.
- Each 12-byte record in a numbered tile pairs its ID with BP−RP or B−V (binary32, NaN for missing measurements). Tile 0 contains 3,129 outer landmarks, including every named HYG source in the shell and all sources with apparent magnitude ≤ 6.5. The other 27,373 entries occupy 64 cubes of side 50 pc. The tile number is `1 + x + 4y + 16z` with axis indices from 0 to 3 across [−100, 100] pc.

### Rendering

[SpatialAtlas](../src/render/spatial.ts) uses the Sun as the solar neighborhood origin, ignoring its small barycentric displacement. Stellar positions remain fixed at J2016.0. Solar System bodies use the current ephemeris. The EQJ basis rotates stellar offsets and the camera together into the Earth-fixed frame. [NearbyPoints](../src/render/nearby-points.ts) subtracts the eye in double precision before writing the vertex buffer. Source colors, sizes and brightness aid recognition. Gaia G and HYG V remain separate photometric systems.

[StarTiles](../src/render/star-regions.ts) prioritizes cubes containing the selected target, followed by nearby cubes intersecting an expanded view cone. The loader starts at most one local request per frame with up to three in flight. Points fade in as their tile becomes ready. Their colors stay in the vertex buffer for the return trip. A failed transfer falls back to default colors without losing the source positions.

At greater distances the renderer groups stars by recursively splitting along the longest Cartesian axis. The point nearest a group's mean position serves as its anchor. Choosing a group opens a closer view of its members. These groups are navigation aids without any claim of physical association. The current target keeps its catalog ID throughout.

A distance-dependent pivot follows Earth, then smoothly converges on the Sun. The directional background crosses over to the nearby cloud between 15 and 90 billion km from the Sun. For stars without a detailed entry the approach stops at 20 million km with a luminous point. [SystemModels](../src/render/system-models.ts) adds the four stars and nine planets described in the [offline system catalog](exoplanets.md). A stellar sphere becomes visible at one projected pixel. Its limb darkening, color and granulation are illustrations. A planet with a measured radius uses a neutral sphere lit from its host. The two other planets use schematic markers. The local diagrams fade in between 250 and 80 million km from the star.

The diagram plane is set relative to the initial view and then fixed in the inertial frame. Each marker has a constant illustrative orbital phase. Dragging rotates the camera around the current center. Zooming away from a planet transfers the pivot toward its star over 3.6 to 9 orbital semimajor axes. Labels point to the host when the diagram is too small to resolve. Camera range in a planet’s data tab refers to the host star.

### Selection and navigation

The [bilingual index](../src/astro/atlas-catalog.ts) covers the 33,188 sources above, 14 Solar System objects and nine exoplanets. It keeps identifiers as strings, including 19-digit Gaia source IDs. Proper names remain searchable in either locale. The Russian interface uses catalog spelling when a translation is unavailable. Both interfaces read and write the same `saved` list. Exoplanet favorites use `atlas.planets` so that the classic workspace never receives an unknown target ID. Filtering the results for the spatial atlas preserves entries outside its coverage. Pinned labels and the interface language use separate local preferences.

The compact catalog summary uses a linear distance scale with the origin and outer limit shown. Stellar distances refer to the Sun, planetary distances to the Sun and moon distances to the parent planet. The detail panel also reports camera range. The Sun locator measures from the camera. The lower scale bar uses the vertical field of view, viewport height and distance to the current pivot, so it only applies at that depth.

The Alpha Centauri member list links HYG 71456, HYG 71453 and Gaia DR3 5853498713190525696. The system heading frames the group around A. The Jupiter list uses the planetary ephemeris for the four Galilean moons. The lists allow selection when projected points overlap. The Alpha Centauri group uses the three catalog positions without simulating the stellar orbit. The number of confirmed planets in the system is shown separately from the count for the selected component.

Back keeps up to 40 in-memory snapshots. Each records the orbit orientation and distance, anchor, any partial transfer, selection, the active tab and the reading position. A paragraph index and fractional offset preserve the location in a story after translation, subject to the scroll limits of the translated text. When restored, a transfer waits for an explicit resume. Body positions follow the current ephemeris. Changing the language only updates the interface.

## Classic sky chart

ORBIT 0.3 draws measured sky directions from two separate local catalogs. Bright HYG stars and streamed Gaia DR3 sources share the camera, simulation clock, search, favorites and field controls. The dedicated atlas uses an inertial pointing direction with equatorial north up. The Solar System view applies the same directions to the background through the shared EQJ-to-ECEF rotation. Distances appear in readouts. Angular zoom changes the field of view while the observer remains at the catalog origin.

![Proxima Centauri and Gaia measurements](screens/gaia-info.png)

## Offline coverage

Credit for Gaia DR3 goes to ESA, Gaia DPAC. The importer selected `gaiadr3.gaia_source` records and joined `gaiadr3.astrophysical_parameters` by source ID for FLAME luminosity. Seventeen sequential TAP queries completed by 2026-12-19 19:08:09 UTC. The snapshot contains 463,573 distinct DR3 source IDs. The Gaia data license is CC BY-NC 3.0 IGO. ESA requires prior authorization for commercial use of data and derived products. [Data and adaptation notice](../public/stars/gaia/NOTICE.txt) · [Gaia DR3 source schema](https://gea.esac.esa.int/archive/documentation/GDR3/Gaia_archive/chap_datamodel/sec_dm_main_source_catalogue/ssec_dm_gaia_source.html) · [ESA archive terms](https://www.cosmos.esa.int/web/esdc/terms-and-conditions).

| Region         | Selection                                                 | Retained sources |
| -------------- | --------------------------------------------------------- | ---------------: |
| All sky        | 7 ≤ G < 10                                                |          450,837 |
| Nearby         | G ≥ 10, parallax ≥ 50 mas, parallax / standard error ≥ 10 |            1,894 |
| Pleiades field | 10 ≤ G < 16 within 2° of ICRS (56.75°, +24.117°)          |           10,844 |

Two sources occur in both extensions. The Pleiades field includes foreground and background objects. The positional selection makes no cluster membership claim. The sample omits most faint Gaia sources across the rest of the sky.

HYG v4.1 adds 28,495 records with V ≤ 7.6, including 379 proper names. The importer advances HYG vectors to J2016.0 and excludes 9,944 Gaia matches within 3″. This angular cut can hide close companions and leave some duplicates. The G and V passbands have different responses, so the combined sample has no single completeness limit. HYG and its adaptations carry CC BY-SA 4.0. [HYG selection and units](astronomy.md) · [David Nash / Astronexus attribution](../public/stars/NOTICE.txt).

## Time and observables

Gaia coordinates are barycentric ICRS at J2016.0 TCB. The model approximates TDB with TT and converts to TCB using IAU 2006 Resolution B3. It uses the two catalog proper-motion components in the tangent plane, including the cosine factor already in `pmra`. Each source has a reference unit vector **r** and a velocity **v** scaled by the initial distance. The direction at elapsed Julian years Δt is normalize(**r** + Δt **v**). Absent velocity components contribute zero. A source without motion retains its epoch direction. HYG uses the same vector propagation from J2000.0 TT in EQJ. Rendering treats the ICRS and EQJ axes as aligned. [Gaia transformations](https://gea.esac.esa.int/archive/documentation/GDR3/Data_processing/chap_cu3ast/sec_cu3ast_intro/ssec_cu3ast_intro_tansforms.html) · [IAU Resolution B3](https://www.iau.org/static/resolutions/IAU2006_Resol3.pdf) · [Implementation](../src/astro/gaia.ts).

For a positive Gaia parallax with signal-to-noise ratio ≥ 10, the reference distance in parsecs is 1,000 divided by the parallax in mas. Measured radial velocity then contributes to perspective motion. The distance at the displayed time includes the change in vector length. The threshold is an application convention. The calculation omits the Gaia zero-point correction, a distance prior, binary acceleration, covariance propagation, aberration and annual parallax. The card reports the original parallax standard error. Extrapolation uncertainty grows with time.

The snapshot includes 459,749 sources with parallaxes and proper motions, 451,717 meeting the distance threshold, 405,448 radial velocities, 266,269 GSP-Phot temperatures and 260,273 FLAME luminosities. GSP-Phot and FLAME values are model estimates. Display colors approximate BP−RP or B−V with a neutral fallback. Point sizes, diffraction effects and the compression of the magnitude range are visual approximations. The scientific readouts use double precision. GPU attributes use single precision.

## Streaming and regeneration

Run `python3 tools/gaia.py` from the project root using Python 3.11 or later. A fresh acquisition needs internet access to the Gaia ESA Archive. The script reuses complete CSV files from `.qa`, checks each header and row count, verifies values and builds a temporary set of magnitude-sorted leaves and an ID index. The latest source file modification time supplies the snapshot timestamp. [Importer and ADQL conditions](../tools/gaia.py) · [Manifest](../public/stars/gaia/manifest.json).

- Octree keys subdivide the ICRS unit sphere within the cube [−1, 1]³. Each octal digit encodes the upper halves of X, Y and Z as bits 0, 1 and 2. The snapshot has 878 leaves at depths 2–7, with at most 1,586 rows per leaf. Each bound expands by 0.014 in unit-vector coordinates to accommodate proper motion from 1800 to 2200.
- A leaf stores 64-byte little-endian records ordered by ascending G. The first 24 bytes are an unsigned 64-bit source ID and two binary64 coordinates in degrees. Ten binary32 values follow in the order listed in the data notice. Missing values use NaN on disk and `null` after decoding. The optional lookup index contains sorted 16-byte records with a 64-bit ID, 32-bit leaf ordinal and 32-bit row ordinal. Both ordinals start at zero. Binary data total 37,085,840 bytes.
- The renderer traverses the octree against the camera frustum and the limiting G magnitude. It draws the qualifying prefix of each visible leaf. The diagnostics count submitted sources, including points later clipped by the GPU. Automatic density depends on vertical field angle. Manual G limits apply to Gaia. A selected fainter source receives a separate marker and a status message.
- At most four transfers run concurrently. Panning cancels obsolete requests. Failures back off for five seconds. The cache keeps visible leaves and up to 60,000 additional sources, evicting least recently used off-screen leaves and disposing of their GPU buffers. HYG stays resident. Exact DR3 lookup loads the index on demand and verifies the ID in the destination row. [Streaming engine](../src/engine/gaia.ts) · [Sky renderer](../src/render/sky.ts) · [Checks and benchmarks](validation.md).
