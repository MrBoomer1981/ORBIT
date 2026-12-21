# ORBIT 0.5.1 for Mac with Apple silicon

Explore the Solar System, browse stars from Gaia DR3 and HYG, view deep-sky images, explore the distribution of galaxies and monitor Earth satellites. The app has a Russian-language interface and runs its calculations locally. Updating the orbital catalog and event feeds requires an internet connection. The calendar and previously loaded data work offline.

## Launch

Open [ORBIT.app](build/0.5.1/ORBIT-darwin-arm64/ORBIT.app) in the workspace. The arm64 build uses a local ad hoc signature and has no Apple notarization. Run the following command from the project root.

```sh
open build/0.5.1/ORBIT-darwin-arm64/ORBIT.app
```

If no window appears after opening the app in Finder or with `open`, run the executable directly. This method was verified on Mac M4.

```sh
env -u ELECTRON_RUN_AS_NODE build/0.5.1/ORBIT-darwin-arm64/ORBIT.app/Contents/MacOS/ORBIT
```

![Saturn in scientific mode](docs/screens/saturn.png)

## Events and alerts

1. Press **E** or click the calendar icon. **Feed** («Лента») shows solar flares from NOAA GOES and recent NASA GCN Circulars. Select a day on the chart or filter by source. Source status and retrieval times appear below the list.
2. **Calendar** («Календарь») calculates lunar phases, global eclipses, conjunctions and oppositions in 90-day intervals. Try April 1, 2024 and choose the solar eclipse on April 8. **Open in Scene** («Открыть в сцене») pauses at maximum eclipse and points the camera toward the shadow. **Now** («Сейчас») restores real time.
3. **History** («История») keeps the editions collected on this Mac. A GCN timestamp is a publication time. Preliminary reports can refer to the same event. The hourly GCN check covers the latest ten Circulars and can miss reports or corrections.
4. **Notifications** («Уведомления») lets you subscribe to event categories, choose a flare class and change the reminder lead time. A future calendar entry can also have its own reminder. Notifications start disabled and use real time while the app runs. Optional macOS banners depend on system permissions.

[Feed, archive and notification behavior](docs/monitoring.md) · [GOES](docs/noaa.md) · [GCN](docs/gcn.md) · [Calendar accuracy](docs/calendar.md).

![April 8, 2024 eclipse in the Earth view](docs/screens/eclipse.png)

## Deep space

1. Press **K** or choose **Space** («Космос»). Browse the images, galaxies, nebulae, clusters, black holes and pulsars. The gallery previews the entry under the pointer or keyboard focus. Select a row to open it.
2. **⌘ K** also accepts names and catalog identifiers. Try `Андромеда`, `NGC 5139`, `M 42`, `M 87`, `M87*`, `Sgr A*`, `PSR J0835-4510` or `Abell 1656`. M87 is the host galaxy. M87* is the central black hole.
3. Switch between a registered field and **Sky chart** («Карта неба»). A ring marks the catalog position. The dashed outline represents the angular extent when available. Choose **On the sky** («На небе») to locate the source of a separate EHT or Chandra image. **L** controls image and marker layers. **R** restores framing.
4. Choose **3D galaxy map** («3D-карта галактик»). Drag to rotate, scroll to zoom and click a point to inspect it. Search by full identifier such as `2MRS 09471545+6754589`. Return to the survey with **3D map** («3D-карта»). **G** opens the star atlas and **S** opens the Solar System menu.

The offline package includes 12,161 OpenNGC records, five additional targets, 21 registered fields and four separate archive images. The 3D view contains 43,507 galaxies from 2MRS. Its radial coordinate uses a linear redshift estimate. Nearby objects and clusters can be significantly displaced. [Methods, data credits and usage limits](docs/deep-space.md).

![The Whirlpool Galaxy in ORBIT](docs/screens/whirlpool.png)

Image credit from NASA, ESA, S. Beckwith (STScI), and The Hubble Heritage Team (STScI/AURA). [ESA/Hubble](https://esahubble.org/images/heic0506a/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The view projects and feathers the original field.

## Stellar atlas

1. Press **G** or click **Stars** («Звёзды») to open the Pleiades field centered on Alcyone. Use the shortcuts along the bottom to point at Proxima Centauri, Barnard's Star, Sirius, Vega or Betelgeuse. Press **G** again to return to the last Solar System target.
2. Drag to pan. Scroll or pinch to change the vertical field of view from 0.4° to 90°. Click a star to select it, **Center** («В центр») to resume tracking or **R** to restore its default field. The simulation clock controls stellar motion.
3. Press **⌘ K** and search for `Сириус`, `Alcyone`, `HYG 32263` or `Gaia DR3 5853498713190525696`. The catalog also accepts a full DR3 source number. **About the Object** («Об объекте») shows the full identifier, measurements, estimated properties and source. Bookmarks and saved viewpoints support stars.
4. Press **L** to toggle HYG and Gaia separately or set the limiting G magnitude. Auto reveals fainter stars at smaller field angles. **D** shows the draw count, cached sources, loading status and errors.

The offline atlas contains 463,573 Gaia DR3 sources and 28,495 HYG entries. Gaia coverage includes a bright all-sky selection, a sample of nearby stars and a deeper field around the Pleiades. Stars are shown as sky directions. Gaia distances are estimates from positive parallaxes with a signal-to-noise ratio of at least ten. The Gaia data use CC BY-NC 3.0 IGO. ESA requires a request for commercial use. [Selection, accuracy and limits](docs/stars.md) · [ESA, Gaia DPAC credits and terms](public/stars/gaia/NOTICE.txt).

![Pleiades in the stellar atlas](docs/screens/pleiades.png)

## Solar System

1. The app opens at Saturn. Drag to see the lit and shadowed sides of the rings. Use **Layers** («Слои») to toggle rings or labels.
2. Press **S** or select **System** («Система»). Orbital overviews appear at the top and the object tabs below. **Orbits** («Орбиты») under the object card returns to the corresponding overview. Select a point or thumbnail to fly to it.
3. Open **Jupiter System** («Система Юпитера») and set the rate to **1 д/с** (one day per second) to watch Io, Europa, Ganymede, and Callisto move. Try **7 д/с** in **All Planets** («Все планеты»). Press Space to pause.
4. **Small Bodies** («Малые тела») includes Ceres, Vesta, Eros, and two comets. **Spacecraft** («Аппараты») opens Voyager 1 and New Horizons. Press **⌘ K** and search by name or identifier, such as `67P`, `Voyager`, or `Европа`. **About the Object** («Об объекте») shows its sources, data coverage, and reference frame.
5. Select **Now** («Сейчас»), then choose **Earth** («Земля») in the lower left or search for it. **Monitoring** («Мониторинг») also returns the camera to Earth.

![Orbits of the inner planets](docs/screens/inner.png)

## Earth and its satellites

1. Drag to rotate Earth. Scroll or pinch on a trackpad to zoom. Press **R** to restore the initial view of the selected object.
2. Select **ISS** («МКС») in the lower left to follow the station. **Approach Station** («К станции») opens a virtual close-up of NASA's model. **H** hides the interface. Press **H** again or **Esc** to restore it. [NASA ISS 3D model](https://science.nasa.gov/resource/international-space-station-3d-model/).
3. Open **Monitoring** («Мониторинг») to see the catalog. Blue points represent spacecraft and orange points represent debris. **L** opens layers and filters. Select a point to inspect it. Use **⌘ K** to search by name or NORAD ID, such as 25544 or 20580. An empty search shows bookmarks.
4. Select the clock to enter a UTC date. Press Space to pause. Drag or click the timeline to seek. The **1×** menu sets the playback rate and supports reverse playback. **Now** («Сейчас») restores system time. **Go to Catalog Date** («К дате каталога») returns to the available snapshot when the selected date falls outside catalog coverage.
5. **Cinema** («Кино») starts a smooth orbit around the selected object. **H** hides the panels, **F** toggles fullscreen, and **D** opens diagnostics. The camera menu can save one viewpoint.

![Virtual close-up of the ISS](docs/screens/station.png)

## Interpreting the data

- The eight planets, the Moon, and four Galilean moons share a common physical scale. Thumbnails and point markers use schematic sizes. Positions are simultaneous and omit light-time corrections. The object card estimates light travel time by dividing the distance by the speed of light.
- Planetary maps include six archival NASA and USGS mosaics and five Solar System Scope cloud-layer reconstructions. Saturn's rings use an illustrative profile. Shadows and scattering are approximate. The maps provide a stylized representation of cloud color and weather. [Planetary map credits and modifications](public/planets/NOTICE.txt).
- The bundled subset for small bodies and distant missions includes seven JPL Horizons trajectories displayed as point markers and paths. Coverage runs from January 1, 2024 to January 4, 2034, inclusive at 00:00 UTC. New Horizons starts on June 9, 2024. The app hides positions outside those dates. Spacecraft markers show forecast positions from the bundled solutions. [Example view](docs/screens/minor.png) · [Trajectory sources and limits](docs/visitors.md).
- The Sun and Moon use geometric positions. Earth rotation assumes UT1 ≈ UTC. The renderer adjusts markers and stellar brightness for the display. Physical sizes and distances are in kilometers.
- Earth uses archival NASA maps from 2004 and 2016. Cloud cover and the solar surface are illustrative. The ISS uses archival geometry with a virtual orientation. Credits and licenses are also available in settings. [Data sources and licenses](public/NOTICE.txt).
- The offline bundle contains 27,289 CelesTrak records from December 19, 2026. SGP4 calculates orbital positions. A solid line shows the previous half orbit and a dashed line shows the predicted next half. GP element uncertainty is unknown. The card flags elements as stale after 3.5 days from their epoch. The app hides positions beyond ±14 days from that epoch. These thresholds control display and carry no accuracy guarantee.
- The full satellite layer pauses at playback rates above 60× in either direction. The selected spacecraft is calculated separately. The desktop app checks for updates at launch and through the button in settings. CelesTrak requests are at least two hours apart. On failure, the app retains the last validated copy.

## Development

Verified with Node.js 24.14.0 and npm 11.9.0. Packaging for macOS requires the system tools `iconutil` and `codesign`. The lockfile pins dependency versions.

```sh
npm ci
npm test
npm start
```

| Command               | Result                                                                                                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | Opens the scene in a browser via Vite. The web version reads local data.                                                                                              |
| `npm run build`       | Runs the TypeScript checks and builds `dist`. Vite reports optional satellite.js WASM imports and the size of the main JavaScript chunk.                              |
| `npm run desktop`     | Runs the built `dist` in Electron.                                                                                                                                    |
| `npm run package:mac` | Packages the macOS app under `build/0.5.1/ORBIT-darwin-arm64`. Close the running copy before rebuilding it.                                                           |
| `npm run check:app`   | Runs an automated check in a separate Electron window. `.qa/report.json` and `.qa/*.png` stay local. The ISS check uses a date within the bundled catalog's coverage. |
| `npm run probe`       | Compares simplified Three.js and CesiumJS scenes.                                                                                                                     |

## Technical documentation

Use English for all internal project materials. Keep the development plan in Russian. [Repository instructions](AGENTS.md) · [Product vision](docs/product-vision.md) · [План разработки](docs/development-plan.md).

[Technical specification](docs/specification.md) · [Architecture and engine selection](docs/architecture.md) · [Data sources](docs/data-sources.md) · [Ephemerides and uncertainties](docs/astronomy.md) · [Monitoring](docs/monitoring.md) · [Deep space](docs/deep-space.md) · [Stellar atlas](docs/stars.md) · [Planets and moons](docs/planets.md) · [Small bodies and missions](docs/visitors.md) · [Satellite propagation](docs/satellites.md) · [Validation results](docs/validation.md)
