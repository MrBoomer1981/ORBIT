# ORBIT 0.11.0 for Mac with Apple silicon

ORBIT opens on Earth. Pull back through the Solar System and nearby stars to the whole Milky Way. The bilingual atlas includes 33,188 Gaia and HYG sources within 100 parsecs of the Sun. This incomplete sample is separate from the [illustrative reconstruction](docs/milky-way.md) of the disk, arms, dust and central region.

![Milky Way with the Sun marked in the disk](docs/screens/galaxy-oblique.png)

## Launch

Open [ORBIT.app](build/0.11.0/ORBIT-darwin-arm64/ORBIT.app) in the workspace or use the command below from the project root. For a source checkout, install the [development dependencies](#development) and run `npm run package:mac` first. The arm64 package uses a local ad hoc signature and has no Apple notarization.

```sh
open build/0.11.0/ORBIT-darwin-arm64/ORBIT.app
```

If no window appears after opening the app in Finder or with `open`, run the executable directly.

```sh
env -u ELECTRON_RUN_AS_NODE build/0.11.0/ORBIT-darwin-arm64/ORBIT.app/Contents/MacOS/ORBIT
```

## Spatial atlas

Drag to orbit the current center. Use the wheel, a trackpad pinch or the plus and minus controls to change distance. The scale bar applies at the depth of the map center.

1. Choose **System** («Система») for the planetary orbits or **Stars** («Звёзды») for the solar neighborhood. Select **EN** or **RU** in the top bar to switch languages in place.
2. Select a map label, a visible point or a search result. **⌘ K** accepts either language and catalog IDs. Try `Проксима Центавра`, `Alpha Centauri B`, `Gaia DR3 5853498713190525696` or `Europa`. Selection stops camera motion. **Data** reveals additional measurements. The bookmark saves a favorite and the pin keeps a landmark visible.
3. Choose **Explore** («Исследовать») or zoom in to approach the selection. Collapse the summary with **Esc** and press it again to clear the selection. Use the system heading at Alpha Centauri or Jupiter to frame its components. Select a member to inspect it. Most stars appear as enlarged light points with schematic colors.
4. Press **Space** to pause or continue a transfer. **Backspace** returns to the previous framing and selection, including any expanded measurements. **R** returns home to Earth. **L** shows layers. The Sun button shows the direction and distance from the camera to the Sun. **H** hides or restores the interface. The menu includes a reduced motion setting.

### From Earth to the Milky Way

Zoom out continuously or choose **Galaxy** («Галактика»). Drag the disk or choose **Face-on** («Сверху») and **Edge-on** («С ребра»). The label at the top identifies the reconstruction. Only catalog objects are selectable. Choose **Sun** to open the solar neighborhood, or zoom inward and click a small interrupted ring to resolve a group of stars. Search for **Canopus** («Канопус») from the wide view and zoom in to visit a star in the expanded sample. Press **Backspace** to return to the disk.

### From a photograph to the sky

![Orion Nebula located in the constellation view](docs/screens/atlas-orion-wide.png)

1. Press **⌘ K**, type `M42` or `M31`, choose the result and open **Image** («Снимок»). Drag the image and zoom in. In Sky, zoom changes the field of view from Earth.
2. Choose **Where is it?** («Где это?») or press **M**. The circle marks the catalog position. The dashed outline marks the image boundaries on the sky. Switch between **Constellation** (42°) and **Closer** (6°). The small all-sky chart shows the field against the Galactic plane.
3. Choose **Back to image** («К снимку») to recover the previous zoom and pointing. **Back to map** («К карте») or **Esc** returns to the spatial camera. **Show in 3D** («Показать в 3D») frames the Sun and a Galactic marker together. Press **Backspace** to retrace that step.
4. Try **Sky** («Небо») with Proxima selected. It shows the [star’s direction from Earth](docs/screens/atlas-proxima-sky.png). For an exoplanet, Sky uses its host star. With no star or deep-sky target it opens on Orion.

The [sky catalog](docs/deep-space.md) contains 12,166 directions, 21 registered images and four standalone archive views. Fifteen Galactic objects have spatial markers. The [Andromeda Galaxy](docs/screens/atlas-m31.png) is beyond the 3D atlas. [M87*](docs/screens/atlas-archive.png) has an independent image scale, so its [sky view](docs/screens/atlas-point.png) shows only the position.

### Exploring a planetary system

![Proxima Centauri b selected in the spatial atlas](docs/screens/guide-b.png)

Try **⌘ K → Proxima Centauri → Explore**. The orbit diagram shows two planets. Select **b** to compare its minimum mass, period and orbital size with Earth. Select **Story** or **Data** to read more. In a narrow window **Compare** opens the graphs in the left pane. Switch languages while reading or viewing an image. Close the image with **Esc**. Press **Backspace** to retrace the route.

Try **TRAPPIST-1** for seven planets. Choose any letter and then **Explore** to see a neutral sphere scaled to the measured radius. Drag to see the illuminated side. Circle sizes follow orbital semimajor axes. The angles and planet positions are schematic. Neither Proxima planet has a measured radius in this selection, so each uses a marker. The four stellar models have illustrative colors and surface patterns.

Articles, measurements and four images are local. Selecting a source opens the publisher’s site in the system browser. The planet counts were checked on December 28, 2026. Other stars retain a compact catalog entry without a planet count.

[System data and sources](docs/exoplanets.md) · [Image credits](docs/system-media.md) · [Catalog and camera notes](docs/stars.md#spatial-atlas-0100) · [Measured route and screenshots](docs/validation.md)

## Classic workspace

Choose **Menu → Classic atlas** («Меню» → «Прежний атлас») for the following features. This workspace retains its Russian interface. Open «Настройки» → «Вернуться в 3D-атлас» to return. Switching workspaces reloads the local page. Saved views stay in the classic workspace. Both workspaces share favorites by ID for objects in common. Exoplanet favorites stay in the spatial atlas. Favorites in the main window include both spatial targets and objects on the Earth sky chart. Only the classic workspace starts the orbital catalog and event services, which require a connection for updates.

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
3. Open the Orion Nebula (`M 42`) or Andromeda Galaxy (`M 31`). Press **M** or choose «Где это?» to widen the field to 42°. The outline shows the photograph’s boundaries on the sky. The all-sky locator marks the target, field of view and Galactic plane. The card gives the constellation and estimated distance. The Orion Nebula lies within the Milky Way, while Andromeda is a separate galaxy about 2.5 million light-years away.
4. Choose «Ближе» for a 6° field or «Созвездие» for the wider view. «К снимку» restores the photograph and its previous framing. Use «Назад» to return to the Solar System camera. **Sky chart** («Карта неба») switches off the image layer. **L** controls image and marker layers. **R** restores the default framing.
5. Try `M87*`. Its EHT reconstruction has an independent image scale. «Где это?» locates the source by direction and «К снимку» restores the archive image. The separate EHT and Chandra images also have an **On the sky** («На небе») shortcut.
6. Choose **3D galaxy map** («3D-карта галактик»). Drag to rotate, scroll to zoom and click a point to inspect it. Search by full identifier such as `2MRS 09471545+6754589`. Return to the survey with **3D map** («3D-карта»). **G** opens the star atlas and **S** opens the Solar System menu.

The offline package includes 12,161 OpenNGC records, five additional targets, 21 registered fields and four separate archive images. The 3D view contains 43,507 galaxies from 2MRS. Its radial coordinate uses a linear redshift estimate. Nearby objects and clusters can be significantly displaced. [Methods, data credits and usage limits](docs/deep-space.md).

![The Whirlpool Galaxy in ORBIT](docs/screens/whirlpool.png)

Image credit from NASA, ESA, S. Beckwith (STScI), and The Hubble Heritage Team (STScI/AURA). [ESA/Hubble](https://esahubble.org/images/heic0506a/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The view projects and feathers the original field.

## Stellar atlas

1. Press **G** or click **Stars** («Звёзды»). The first visit opens the Pleiades field centered on Alcyone. Use the shortcuts along the bottom to point at Proxima Centauri, Barnard's Star, Sirius, Vega or Betelgeuse. Press **G** again to return to the previous Solar System view.
2. Drag to pan. Scroll or pinch to change the vertical field of view from 0.4° to 90°. Click a star to select it, **Center** («В центр») to resume tracking or **R** to restore its default field. The simulation clock controls stellar motion.
3. Press **⌘ K** and search for `Сириус`, `Alcyone`, `HYG 32263` or `Gaia DR3 5853498713190525696`. The catalog also accepts a full DR3 source number. **About the Object** («Об объекте») shows the full identifier, measurements, estimated properties and source. Bookmarks and saved viewpoints support stars.
4. Press **L** to toggle HYG and Gaia separately or set the limiting G magnitude. Auto reveals fainter stars at smaller field angles. **D** shows the draw count, cached sources, loading status and errors.

The offline atlas contains 463,573 Gaia DR3 sources and 28,495 HYG entries. Gaia coverage includes a bright all-sky selection, a sample of nearby stars and a deeper field around the Pleiades. Stars are shown as sky directions. Gaia distances are estimates from positive parallaxes with a signal-to-noise ratio of at least ten. The Gaia data use CC BY-NC 3.0 IGO. ESA requires a request for commercial use. [Selection, accuracy and limits](docs/stars.md) · [ESA, Gaia DPAC credits and terms](public/stars/gaia/NOTICE.txt).

![Pleiades in the stellar atlas](docs/screens/pleiades.png)

## Solar System

1. The app opens at Saturn. Drag to see the lit and shadowed sides of the rings. Use **Layers** («Слои») to toggle rings, trajectories or labels.
2. Press **S** or open **System** («Система») for orbital overviews and object tabs. Select a body from a thumbnail, a scene marker or **⌘ K** search. Its card opens while you stay at your current position.
3. Try searching for `Земля` and choosing «Лететь». Once there, select `Европа` to plan the next leg from Earth.

   | Action | Result |
   | --- | --- |
   | «Посмотреть» | Turn toward Europa from the current position. The card identifies any body blocking the view. |
   | «Показать в системе» | See the observer and target together. Follow the hierarchy from the Solar System to Jupiter and Europa to identify the neighboring moons. |
   | «Лететь» | Start the flight. Change camera speed from 0.5× to 2× or press **P** to stop and resume the camera. **Space** pauses or resumes simulation time independently. |

4. Press **M** («Где я?») for a local overview. «Вы здесь» marks the original observer and the cone shows the viewing direction. Drag to rotate, or choose «Сверху» or «Сбоку». «Между центрами» measures the distance between two bodies at the current UTC. The camera-to-target distance appears separately. «Вернуться» or **Esc** restores the original view. «Назад» or **Backspace** steps back through selections and camera views at the current simulation time.
5. Open **Jupiter System** («Система Юпитера») and set the rate to **1 д/с** (one day per second) to watch Io, Europa, Ganymede and Callisto move. Try **7 д/с** in **All Planets** («Все планеты»). In **Science** («Наука»), use the pin on a card to keep a landmark visible as you select other bodies.
6. **Small Bodies** («Малые тела») includes Ceres, Vesta, Eros and two comets. **Spacecraft** («Аппараты») lists Voyager 1 and New Horizons. Search by name or identifier, such as `67P` or `Voyager`. **About the Object** («Об объекте») shows sources, data coverage and the reference frame.

![Earth observer and Europa selected in the Solar System overview](docs/screens/navigation-system.png)

### Camera controls

- In **Camera** («Камера»), choose «Вращение» to orbit the reference body, «Слежение» to look around while following it or «Автооблёт» for a slow automatic orbit. «Минимум движения» reduces camera animation.
- In «Свободный полёт», drag to look around. Move with **WASD** or the arrow keys, rise with **E** and descend with **Q**. The wheel moves the camera forward or backward. In this mode **S**, **D** and **E** control movement. Use the toolbar for the Solar System, diagnostics and events.
- Adjust «Поле зрения» to change the lens angle. Use **R** to restore the reference body’s initial framing. «К освещённой стороне», «В плоскость системы» and «Север вверху» provide explicit alignment controls.
- «Запомнить ракурс» stores up to eight views locally, newest first. Open «Камера» and select a numbered view to recall it at the current simulation time. The app also reads a viewpoint saved in 0.5.1.
- **Cinema** («Кино») reduces the overlays while keeping the camera under your control. Choose «Автооблёт» before switching to Cinema if you want automatic motion. **H** hides the controls while preserving image credits. Press **H** again or **Esc** to restore them. **F** toggles fullscreen and **D** opens diagnostics.

## Earth and its satellites

1. Select **Earth** («Земля») and choose «Лететь». Drag to rotate around Earth. Press **M** for the Earth–Moon overview.
2. Select **ISS** («МКС») and choose «Лететь» to follow the station. **Approach Station** («К станции») opens a virtual close-up of NASA's model. In orbit mode, scroll or pinch to pull back from the ISS through the Earth–Moon system to the outer planets. Reverse the gesture to return. [NASA ISS 3D model](https://science.nasa.gov/resource/international-space-station-3d-model/).
3. **Monitoring** («Мониторинг») enables the satellite catalog at your current viewpoint. Fly to Earth to see the points if you are far away. Blue points represent spacecraft and orange points represent debris. **L** opens layers and filters. Select a point to inspect it. Use **⌘ K** to search by name or NORAD ID, such as 25544 or 20580. An empty search shows bookmarks.
4. Select the clock to enter a UTC date. Press Space to pause. Drag or click the timeline to seek. The **1×** menu sets the playback rate and supports reverse playback. **Now** («Сейчас») restores system time. **Go to Catalog Date** («К дате каталога») returns to the available snapshot when the selected date falls outside catalog coverage.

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

| Command | Result |
| --- | --- |
| `npm run dev` | Starts a local Vite server. Open the printed URL in a browser to explore the bundled data. |
| `npm run build` | Runs the TypeScript checks and builds `dist`. Vite reports optional satellite.js WASM imports and the size of the main JavaScript chunk. |
| `npm run desktop` | Runs the built `dist` in Electron. |
| `npm run package:mac` | Packages the macOS app under `build/0.11.0/ORBIT-darwin-arm64`. Close the running copy before rebuilding it. |
| `npm run check:neighborhood` | Checks selection, Proxima b, language change, the disk in both orientations, star groups, Canopus and return to Earth. |
| `npm run check:navigation` | Checks the ISS zoom round trip, flights to the Moon and Europa, compact controls, saved views and return from sky overviews in Electron. |
| `npm run check:app` | Runs the classic workspace regression check in a separate Electron window. All Electron checks save `.qa/report.json` and `.qa/*.png` locally. The ISS check uses a date within the bundled catalog's coverage. |
| `npm run probe` | Compares simplified Three.js and CesiumJS scenes. |

## Technical documentation

Use English for all internal project materials. Keep the development plan in Russian. [Repository instructions](AGENTS.md) · [Product vision](docs/product-vision.md) · [План разработки](docs/development-plan.md).

[Technical specification](docs/specification.md) · [Architecture and engine selection](docs/architecture.md) · [Data sources](docs/data-sources.md) · [Ephemerides and uncertainties](docs/astronomy.md) · [Monitoring](docs/monitoring.md) · [Deep space](docs/deep-space.md) · [Stellar atlas](docs/stars.md) · [Planets and moons](docs/planets.md) · [Small bodies and missions](docs/visitors.md) · [Satellite propagation](docs/satellites.md) · [Validation results](docs/validation.md)
