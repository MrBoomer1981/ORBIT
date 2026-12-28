# Deep space in ORBIT

## Earth sky in the bilingual atlas · 0.11.0

The main window shares the [offline catalog](../src/engine/deep.ts), IDs, plate geometry, credits and favorites with the classic workspace. The [sky index](../src/astro/sky-catalog.ts) adds bilingual names and ranks the curated image first for a shared alias. The English constellation labels follow the [IAU list](https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx). The Sky search filter lists deep-sky entries, with the image collection first.

**Sky** («Небо») opens an [independent angular camera](../src/render/earth-sky.ts) in the same window. It uses the catalog direction of the selected object, star or planetary host, with M 42 as the starting field for Solar System views. The star field uses the J2016.0 epoch of the spatial sample. Astronomy Engine assigns a constellation to each stellar direction. HYG provides the wide view. Fainter Gaia points fade in from 38° to 9° while the selected source remains marked. The lines in [Orion](screens/atlas-orion-wide.png) and [Andromeda](screens/atlas-m31-wide.png) are visual guides through named HYG stars. They have no role in assigning constellations.

The **Where is it?** action keeps an inertial pointing quaternion and the displayed vertical field angle. The [overlay](../src/ui/sky-guides.ts) projects all four corners of the same tangent plane as the image. A small field can be only a few pixels wide. **Closer** shows the [6° view](screens/atlas-orion-near.png). Both presets center the object, which can be offset from the image center. The all-sky locator uses the active projection, including the horizontal shift that leaves room for the card. **Back to image** restores the saved pose. The two EHT and two Chandra images have their own magnification and pan, with no projected outline. Spatial history retains the angular camera and the separate image framing when switching to 3D.

**Show in 3D** uses fifteen positions. They cover M 1, 3, 8, 13, 16, 17, 20, 27, 42, 45, 57 and 78, Sagittarius A* and the Crab and Vela pulsars. The [spatial camera](../src/render/spatial.ts) multiplies the catalog center direction by the existing rounded distance estimate and applies the same axes and Sun translation as the stellar sample. The Crab pulsar and M 1 have almost the same projection. Either ID can be selected in search. Sagittarius A* uses its catalog direction and approximate 27,000 ly distance, so it can differ slightly from the schematic disk center at 8,200 pc. The markers have no physical radius or surface and the approach stops at 20 pc. Images stay on the Earth sky or in the separate viewer. Extragalactic objects and objects without a local distance estimate have no spatial destination.

[Orion image](screens/atlas-orion.png) · [Orion in 3D](screens/atlas-3d.png) · [Compact English view](screens/atlas-compact-wide.png) · [Validation](validation.md)

## Classic workspace · 0.6

The sky chart and the galaxy map answer different questions. The chart shows directions on the sky and measured angular sizes where available. The map shows how galaxies are distributed in redshift space. They share search, bookmarks and camera controls. The data are archival and stay fixed when the simulation date changes.

## Chart and search

[OpenNGC](https://github.com/mattiaverga/OpenNGC) by Mattia Verga and contributors supplies 12,161 records. The [importer](../tools/deep-catalog.py) retains 10,522 galaxies, 433 nebulae and related objects, 726 open clusters and associations, 208 globular clusters, 270 galaxy pairs, triples and groups, and two other Messier entries. Group and component entries can describe overlapping parts of the sky. All 110 Messier and 109 Caldwell numbers are indexed. OpenNGC treats the disputed M102 as an alias of M101. NGC 5866 has an independent entry. The adapted database is distributed under [CC BY-SA 4.0](../public/deep/catalog/NOTICE.txt).

The [catalog decoder](../src/astro/deep.ts) preserves the measurement band, redshift sign, angular axes, position angle, morphology and missing values. The [supplement](../src/engine/deep.ts) adds the Coma cluster, two black holes and two pulsars. Its 24 Messier distances are rounded estimates from NASA's [Hubble Messier Catalog](https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/) and ESO/EHT for M87. Each record links to its source through the identifier and [archive notes](../public/deep/compact/NOTICE.txt). Catalog velocities and 2MRS velocities can have different reference frames. No automatic cross-match joins these datasets.

The chart projects equatorial unit directions in the stellar atlas. A magnitude threshold reduces clutter at wide angles. A selected object stays eligible even if it has no magnitude. A fixed-size ring marks a center. A larger dashed ellipse represents an approximate angular extent using the measured major and minor axes and the position angle east of north. If the orientation or minor axis is missing, a circle uses the major diameter. A selected star has priority over a coincident cluster label. This matters for Alcyone and the Pleiades.

## Finding a photo on the sky

**«Где это?»** (M) opens a temporary sky view from Earth. **«Созвездие»** frames 42° vertically and **«Ближе»** frames 6°. The amber circle marks the catalog position. On a registered field the dashed rectangle follows the corners of the same tangent plane used for the photo. The rectangle can be offset from the catalog center. Dragging or zooming changes the viewing direction or angular scale. Named HYG stars provide references in the sky. Objects next to one another in this view can be at very different distances.

The [locator](../src/ui/sky-locator.ts) uses the Astronomy Engine EQJ-to-Galactic rotation and an equal-area Hammer projection. Galactic north is up, longitude increases to the left and the Galactic center lies at the origin. The background contains named HYG sources at J2000. The cyan contour follows the actual camera, including the off-center projection. The renderer unprojects 16 intervals along each edge, removes the sky rotation and splits the contour where Galactic longitude crosses 180°. The orange marker gives the direction of the selected object. The line from the marker to the Galactic plane is an angular guide.

[Depth comparisons](../src/engine/sky-context.ts) use rounded distances from the bundled supplement. For example, the Orion Nebula (M 42) is about 1,500 light-years from Earth within the Milky Way. The Andromeda Galaxy (M 31) is about 2.5 million light-years away. The Galactic center reference is 27,000 light-years away. For objects at a similar distance to the center, the comparison uses M 42. For distances above five million light-years it uses M 31. Ratios illustrate scale and inherit the uncertainties in both measurements. A missing distance stays unknown. The chart does not infer a distance from an angular diameter, a nearby star or a 2MRS entry.

**«К снимку»** restores the original zoom and pointing. A separate archival reconstruction such as M87* has no registered angular field in this package. The app opens the sky at the source direction and restores the independent image on return. Choosing a neighboring star from a wide view keeps the current field of view. **«Назад»** returns to the source view and then to the retained Solar System camera at the current simulation time.

[Orion](screens/sky-orion-neighborhood.png) · [Andromeda](screens/sky-m31-neighborhood.png) · [M87*](screens/sky-m87-neighborhood.png).

## Archive imagery

The [field manifest](../public/deep/fields/manifest.json) records the source URL, full credit, checksum, center, orientation and angular spans of 21 registered images. The [importer](../tools/deep-fields.py) derives the field center from the embedded Astronomy Visualization Metadata, including the reference pixel. The Coma cutout uses the center and scale requested from the Legacy Surveys viewer. See the [image credits and license terms](../public/deep/fields/NOTICE.txt).

The [renderer](../src/render/deep.ts) places each JPEG on an inward-facing tangent plane. At zero rotation, celestial east is left and north is up. At a clockwise north angle θ the screen axes expressed in local east and north are

- Right = −east cos θ + north sin θ
- Up = east sin θ + north cos θ

A plane at radius r has width 2r tan(width / 2) and the analogous height. The initial view centers the image. **Center** («В центр») aims at the catalog coordinates. The two positions can differ for a crop or an extended source. M3 and M13 show cluster cores. Image colors depend on the source bands and processing. The app feathers the edges and adjusts display exposure. These views support visual orientation. Astrometry and photometry require the original calibrated data.

The [Sagittarius A*](https://www.eso.org/public/images/eso2208-eht-mwa/) and [M87*](https://www.eso.org/public/images/eso1907a/) images are EHT Collaboration radio reconstructions. The [Crab](https://chandra.harvard.edu/photo/2018/crab/) and [Vela](https://chandra.harvard.edu/photo/2013/vela/) images show pulsar environments. These four archive views have independent display scales. Their sky views use the associated reference positions. Release years identify publications. The original data can predate publication by years.

## Distribution of galaxies

![2MRS redshift space as seen from outside the central distribution](screens/web.png)

The [2MASS Redshift Survey](https://doi.org/10.1088/0067-0049/199/2/26) by Huchra et al. (2012) provides the data. The [importer](../tools/deep-redshift.py) retains 43,507 of the 44,599 rows from [CDS/VizieR table 3](https://doi.org/10.26093/cds/vizier.21990026) with positive barycentric cz. A nonpositive velocity falls outside this radial convention. Missing regions also reflect extinction in the Galactic plane, the brightness limit and survey coverage. Sparse regions need careful interpretation.

The [decoder](../src/astro/redshift.ts) computes z = cz / c with c = 299,792.458 km/s and radius D = cz / H₀ in Mpc. The adopted H₀ is 70 km/s/Mpc. Equatorial J2000 direction cosines multiplied by D give the three coordinates. A point's color varies from blue at 30 Mpc or less to orange at 215 Mpc or more. Marker size depends on apparent Kₛ magnitude and camera range. Guide circles show 50, 100 and 200 Mpc in the equatorial plane. The camera range describes the viewpoint relative to the selected center.

D is a linear redshift-space coordinate. Galaxies have peculiar velocities and the observer also moves. This can severely distort nearby distances and elongate clusters along the line of sight. The reported uncertainty on cz excludes these systematic effects. No flow correction or cosmological distance integration is applied. The model describes a local survey volume.

## Reproduction and distribution

Run the following from the repository root with Python 3 and the project dependencies installed. The importers use pinned checksums. They use local copies when available and require network access for missing inputs.

```sh
python3 tools/deep-catalog.py
python3 tools/deep-fields.py
python3 tools/deep-redshift.py
npm test
npm run check:app
```

The four supplemental JPEGs are bundled separately. Their [source URLs and credits](../public/deep/compact/NOTICE.txt) identify the original files. The [survey notice](../public/deep/redshift/NOTICE.txt) records the unresolved permissions for public redistribution and commercial use of the 2MRS extract. The local build has no blanket clearance for distribution. Preserve per-image attribution and check the applicable terms for third-party components.
