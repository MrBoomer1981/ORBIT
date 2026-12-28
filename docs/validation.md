# ORBIT validation

## ORBIT 0.11.0 · December 28, 2026

The [Earth sky](deep-space.md) was exercised in the built Electron renderer with a separate profile on Apple M4. The interaction pass used 1495 × 983 and 890 × 600 windows. The English and Russian interfaces shared the same local data. The pass recorded no HTTP or HTTPS requests and no renderer errors.

### Image and map round trips

- Opened [M 42](screens/atlas-orion.png) from search, zoomed and dragged the image, then used **Where is it?** to see [Orion at 42°](screens/atlas-orion-wide.png) and the [6° outline](screens/atlas-orion-near.png). The card placed the object in the Milky Way at about 1,500 ly. **Back to image** reproduced the captured frame byte for byte. The check passed with reduced motion and with animated zoom.
- Repeated the zoom and pan on [M 31](screens/atlas-m31.png). The [wide field](screens/atlas-m31-wide.png) placed Andromeda outside the Milky Way at about 2,500,000 ly. Switched languages, used the closer view and returned to the original language and framing. The captured PNGs were identical. Also checked the [compact layout](screens/atlas-compact-wide.png).
- Opened the [M87* archive](screens/atlas-archive.png). The [position on the sky](screens/atlas-point.png) had no field rectangle and no spatial action. The standalone image retained its magnification. Omega Centauri had a registered image and no distance in this snapshot. No 3D action was offered.
- Visited all 15 eligible Galactic markers and checked their separation from the Sun. Initial framing pushed M 13 and the Sun to the lower edge and placed the Sun off screen for M 16. After adjusting the Galactic pivot, the checks found both positions in frame. [M 13](screens/atlas-m13-map.png) · [M 42](screens/atlas-3d.png) · [Sagittarius A*](screens/atlas-sgr3d-detail.png).
- Paused an animated flight to M 42, entered Sky and returned. The displayed distance was unchanged and the flight resumed to the catalog target. **Back** from a marker restored its sky view. Entering [Sky from Proxima](screens/atlas-proxima-sky.png), showing the star in 3D and retracing the steps restored the Proxima data tab. Saving Sagittarius A* preserved the existing M 42, Earth and numeric 25544 favorites.

### Build and regression checks

The [spatial route](measurements-atlas-0.11.0.json) covered Earth, Proxima, planet b, the whole Galaxy, Canopus and the return to Earth. Across 13 measured segments at 2208 × 1360 drawing pixels, the 95th percentile of frame intervals ranged from 17.7 to 18.4 ms. The maximum was 18.8 ms. These timings describe the synthetic spatial route. The sky checks verified behavior and images.

TypeScript, formatting and 39 targeted checks in seven test files passed. Vite retained the optional satellite.js WASM import and large chunk warnings. The local arm64 application passed strict signature verification. All 1,049 renderer files, five desktop files and the ICNS icon matched the build. The optional .icon format was absent. The packaged executable started with a clean profile and ran for 5.5 seconds before a requested exit with no logged errors. This is a local ad hoc build without Apple notarization. The pass did not cover a physical trackpad, a participant study, a 30-minute session or a complete classic workspace regression.

## ORBIT 0.10.0 · December 28, 2026

The [spatial sample](stars.md) contains 33,188 distinct IDs, including the original 2,686 records. An offline comparison against the packaged Gaia and HYG sources checked positions, magnitudes and colors for the entire sample. All 64 detail tiles decoded with the expected membership. Search found all 264 HYG proper names. Catalog coverage and the [Milky Way model](milky-way.md) have separate limits.

### Selection and orientation

The continuous wheel route reached the [whole disk](screens/galaxy-top.png) from Earth. It checked the Sun–center separation, both orientation controls, an empty hit at the map center, the Sun's projected region and a group at its projected position. On the way back out, both the Sun and the selected Canopus label remained visible. Zoom reached the catalog position of [Canopus](screens/galaxy-canopus-close.png) within 1 km in the model. This checks camera arithmetic only. Back restored the Galactic range and Home restored the starting distance. The earlier Proxima b route also passed.

A second pass in a separate Electron profile used reduced motion at 1495 × 983 and 890 × 600. It exercised the [oblique](screens/galaxy-oblique.png), [face-on](screens/galaxy-top.png) and [edge-on](screens/galaxy-edge.png) views, zoom through the [Local Arm](screens/galaxy-arm.png), a pointer click on a [group ring](screens/galaxy-outer.png) and the [resolved area](screens/galaxy-opened.png) centered on Gaia DR3 437651330606123520. It checked [Canopus data](screens/galaxy-canopus.png), the Sun shortcut and a second arrival starting with [Proxima selected on the disk](screens/galaxy-proxima-wide.png). Russian and English controls fit in the [compact window](screens/galaxy-compact-en.png). This pass recorded no HTTP or HTTPS requests.

### Measured route

The [full route](measurements-atlas-0.10.0.json) used synthetic wheel events with normal camera motion on Apple M4 at 2208 × 1360 drawing pixels. Each segment reports requestAnimationFrame intervals excluding screenshots. An initial run showed an 83.3 ms interval near 58 pc on the first approach to the disk. After moving texture upload and shader preparation into startup, that interval did not recur in the following run.

| Segment | Frames | p95 ms | Max ms |
| --- | ---: | ---: | ---: |
| Earth to lunar orbit | 87 | 17.6 | 33.3 |
| Solar overview | 132 | 17.6 | 33.4 |
| Nearby stars | 151 | 17.6 | 17.7 |
| Proxima | 306 | 17.6 | 17.7 |
| Proxima b | 97 | 17.6 | 17.7 |
| Home from Proxima | 587 | 17.6 | 17.7 |
| Earth to full disk | 363 | 17.7 | 17.7 |
| Edge-on turn | 81 | 17.7 | 17.7 |
| Face-on turn | 80 | 17.7 | 17.7 |
| Disk to navigation groups | 97 | 17.6 | 17.7 |
| Back out with Canopus selected | 97 | 17.7 | 17.7 |
| Approach to Canopus | 412 | 17.6 | 17.7 |
| Disk to Earth | 427 | 17.3 | 17.7 |

TypeScript, formatting and 39 checks across seven focused test files passed. Vite retained the existing optional satellite.js WASM import and chunk size warnings. The arm64 application passed local signature verification. All 1,049 renderer files, five desktop files and the ICNS icon matched the build. The optional .icon format was absent. The packaged executable started with an isolated profile, ran for 5.5 seconds and exited on request without logged errors. Interaction checks ran against the built renderer in Electron.

The user reported smooth motion and easy Sun location on a physical M4 trackpad for the previous Earth–Proxima round trip. The extended Galactic route has only synthetic input coverage. The sustained thermal run and full classic regression were outside this check.

## ORBIT 0.9.0 · December 28, 2026

The [system catalog](exoplanets.md) adds four stellar entries and nine planets within the existing 20 pc sample. The automated route first selected TRAPPIST-1 and then [Proxima Centauri](screens/guide-proxima.png). Both selections preserved the camera pose. The route approached Proxima, picked [planet b](screens/guide-b.png) at its projected position and centered the camera on its schematic marker. The measured center error was below 0.1 km in the model. This checks numerical precision only. Planet phases and orientation are illustrative.

After switching to English, Back restored the Earth comparison and then the original view with the stellar measurements open. A separate Electron pass exercised the following cases at 1495 × 983 and 890 × 600 with reduced motion.

- Both [the stellar model](screens/guide-alpha-b-model.png) and the two Hubble photographs opened. The [Proxima photograph](screens/guide-hubble.png) and [artist’s impression of b](screens/guide-b-art.png) displayed distinct labels, credits and license links. All four JPEGs decoded. Switching languages in the viewer retained the article and the same visible paragraph, with scroll limited by the translated article height.
- The [measurements for b](screens/guide-b-data.png) include the minimum mass and an explicit missing radius. The [compact comparison](screens/guide-compact-mass.png) uses the orbit size instead of a radius. A [catalog-only star](screens/guide-ordinary.png) had no additional comparisons or planet count.
- The [seven-planet diagram](screens/guide-trappist-map.png) allowed selection of [TRAPPIST-1 e](screens/guide-e.png) and approach to its [neutral sphere](screens/guide-e-model.png). The [compact view](screens/guide-compact-e-compare.png) kept the radius comparison on the same scale. The planet was saved, pinned and retrieved from favorites in the isolated profile.
- The spatial pass recorded zero HTTP or HTTPS requests. All 25 reference URLs matched the desktop source policy. Opening a separate browser was excluded from this offline check.

### Measured route

The [Electron route](measurements-atlas-0.9.0.json) used synthetic wheel input and normal camera motion on Apple M4 with a 2208 × 1360 drawing buffer. Frame intervals exclude screen captures and the repeated approach.

| Segment | Frames | p95 ms | Max ms |
| --- | ---: | ---: | ---: |
| Earth to lunar orbit | 87 | 17.2 | 33.4 |
| Solar overview | 132 | 17.5 | 33.4 |
| First display of spatial stars | 153 | 17.4 | 17.7 |
| Approach to Proxima | 309 | 17.4 | 17.7 |
| Approach to Proxima b | 97 | 17.2 | 17.6 |
| Return to Earth | 587 | 17.2 | 17.7 |

TypeScript, formatting and all 34 focused checks in five test files passed. The production build retained the existing satellite.js optional WASM import and chunk size warnings. The packager could not fetch the checksum list from GitHub. It now verifies the cached Electron 45.8.2 runtime against the checksums shipped in the installed Electron package. The arm64 application passed local signature verification. Its ICNS matched the generated file, and all 981 renderer files and five desktop files matched the ASAR contents byte for byte. The executable launched with a separate profile and exited cleanly on request after 5.5 seconds with no logged errors. The interactive checks ran on the built renderer in Electron. Physical trackpad response, the 30-minute thermal run and full classic regression remain unverified.

## ORBIT 0.8.0 · December 26–27, 2026

### Bilingual layout and controls

The initial mockups used frames from the 0.7.0 renderer. Each sheet shows Earth, nearby stars, selection and arrival. The compact sheets use [Russian](screens/atlas-mockup-compact-ru.png) and [English](screens/atlas-mockup-compact-en.png) at 890 × 600. The full-size sheets use [Russian](screens/atlas-mockup-full-ru.png) and [English](screens/atlas-mockup-full-en.png) at 1710 × 1107. A separate Electron pass checked the live UI at the minimum window size and an emulated display-sized viewport in both languages with reduced motion.

- [Earth](screens/atlas-earth.png) → [nearby stars](screens/atlas-stars.png) → [selection](screens/atlas-selection.png) → [Proxima](screens/atlas-proxima.png). Back reproduced longitude, latitude, tilt, distance, selection and expanded data in the new language. A wheel gesture reached the selected star with its summary collapsed.
- [Cross-language search](screens/atlas-search.png) covered Alpha Centauri and its three entries. [The compact view](screens/atlas-data.png) keeps the entire Gaia ID visible by replacing the distance chart with the expanded readout at low heights. [A catalog-only star](screens/atlas-gaia.png) also supported selection and approach. The [Alpha Centauri list](screens/atlas-alpha-en.png) and [Jupiter overview](screens/atlas-jupiter.png) supported selection of individual components.
- [Labels over bright clouds](screens/atlas-bright.png) and [a summary over Earth](screens/atlas-compact.png) were checked alongside the dark star field. For a solid white background under the map label, the text and composited scrim are #D3D3D3 and #333333, giving 8.44:1 contrast. The graph ticks at #999999 against the lightest pane background of approximately #1A1A1A give 6.11:1. These checks cover representative foregrounds and backgrounds, excluding antialiased edge pixels and fade transitions.
- In an isolated test profile, the language, Proxima pin and favorite survived a restart. Adding and removing the star retained the existing entries for Earth, a numeric satellite ID and M42. No external requests were observed in the spatial workspace. The classic workspace retains its separate network services.
- Some hidden-window runs stalled after a resize and reload. An independent requestAnimationFrame counter also stopped while the page and textures were available. Two round trips between the visible workspaces at 890 × 600 reached the ready state on all four loads. A separate hide, resize, reload and show pass resumed frame updates. The production window retains its normal background throttling.

### Measured route

The [isolated route](measurements-atlas-0.8.0.json) used synthetic wheel input in Electron on Apple M4 with a 2208 × 1360 drawing buffer. Intervals exclude screenshot capture and the unmeasured repeat approach. A previous run concurrent with other Electron checks included two intervals of 83–84 ms. The table covers the final run with no parallel checks.

| Segment | Frames | p95 ms | Max ms |
| --- | ---: | ---: | ---: |
| Earth to lunar orbit | 88 | 17.6 | 17.7 |
| Solar overview | 133 | 17.6 | 17.7 |
| First display of spatial stars | 153 | 17.6 | 17.7 |
| Approach to Proxima | 317 | 17.6 | 17.7 |
| Return to Earth | 595 | 17.5 | 17.7 |

All 33 cases in the five focused test files passed. TypeScript, formatting and the production build passed. The local arm64 signature verified. The packaged archive matched all 974 files in dist and all five desktop files. The packaged executable started with a separate profile, ran for 5.5 seconds and exited cleanly on request with no logged errors. The route checks ran against the built renderer in Electron. Physical trackpad response, sustained thermal performance and full classic regression remain unverified.

## ORBIT 0.7.0 · December 26, 2026

The [offline Electron route](measurements-neighborhood-0.7.0.json) used an Apple M4 with a 2208 × 1360 drawing buffer. The run started after Earth assets had loaded. Intervals use requestAnimationFrame timestamps, excluding screenshot capture. These are short route measurements. The 0.6.0 navigation run used a different path and reported 17.0–17.5 ms p95 on the ISS zoom legs.

| Segment | Frames | p95 ms | Max ms |
| --- | ---: | ---: | ---: |
| [Earth](screens/neighborhood-earth.png) to [lunar orbit](screens/neighborhood-moon.png) | 88 | 18.6 | 18.7 |
| [Solar overview](screens/neighborhood-solar.png) | 133 | 17.6 | 17.7 |
| [First display of spatial stars](screens/neighborhood-stars.png) | 154 | 17.6 | 17.7 |
| [Selection](screens/neighborhood-selection.png) to [Proxima](screens/neighborhood-proxima.png) | 317 | 17.6 | 17.7 |
| Return to Earth | 595 | 17.6 | 17.7 |

An initial traversal included a 65.7 ms interval. With orbital sampling spread over earlier frames the spike did not recur on two passes. An intermediate automated run timed out during approach immediately after resizing the hidden window. The measured route keeps its original size throughout and checks compact layout afterwards. A separate offline smoke run resized the window down and back, recorded ten frames in 164 ms and switched to the classic workspace and back.

The route checked rapid reversal, selection without zoom, projected hit testing, pause, home distance and the Sun landmark. Proxima's heliocentric position measured 1.30197055 pc. The uploaded offsets at Proxima gave an angular displacement from the solar view of 1.135 radians for Alpha Centauri A and 0.0215 radians for a control source beyond 18 pc. The four focused test files passed 32 cases. The run used synthetic wheel input. Physical trackpad feel, sustained thermal performance and full classic regression remain unverified for this version.

## ORBIT 0.6.0 · December 22–23, 2026

The 180 tests in 22 files passed on Apple M4 arm64. TypeScript, formatting and the production build passed. The Electron runs use separate profiles with no network updates. The [full regression report](measurements-0.6.0.json) includes the event, catalog, rendering and navigation scenarios. The [focused run](measurements-navigation-0.6.0.json) repeats the route on the final camera revision.

### Orientation while viewing photos

The reported loss of orientation occurred when browsing images of nebulae and galaxies. The automated scenario starts from the same paused Solar System camera for each example. It checks the source, the camera pointing and field of view after returning from the sky, then the original observer, selection and UTC after leaving the chart.

| Starting view | What the check covers |
| --- | --- |
| [Orion Nebula](screens/sky-orion-neighborhood.png) | The registered field opens at roughly 0.46°. At 42° the card identifies Orion, the Milky Way and a distance of about 1,500 light-years. Picking Betelgeuse keeps the wide field. Back restores the source photo and then the solar camera. |
| [Andromeda Galaxy](screens/sky-m31-neighborhood.png) | The field opens at roughly 3.10°. The overview shows the galaxy outside the Milky Way at about 2.5 million light-years. The [890 × 600 layout](screens/sky-m31-compact.png) keeps the locator and return control accessible. The photo's pointing and zoom survive a resize. |
| [M87*](screens/sky-m87-neighborhood.png) | The direction appears in Virgo. The separate EHT image has no matching angular field. Toggling the image layer in the overview leaves the sky visible. Returning restores the same archive file and credit. |

The distance checks use the bundled estimates. The [registration tests](../src/render/deep.test.ts) verify corner angles and target containment for all 21 fields, compare the image checksums with the manifest, check constellation names throughout the catalog and exercise missing distances. The [locator tests](../src/ui/sky-locator.test.ts) cover the Galactic center, the poles, the longitude seam, the changing field of view and projection shift. See [methods and limits](deep-space.md#finding-a-photo-on-the-sky).

### Observer, destination and camera motion

The [0.5.1 baseline](navigation-baseline.md) recorded zero visible body labels across 324 sampled flight frames. In 0.6.0 the [Electron scenario](../src/navigation-qa.ts) checks the departure and destination at specific midflight points. Those checks do not measure label visibility on every frame. Search must leave the observer in place. Looking toward Europa must preserve the observer position, and leaving an overview must restore its orientation and lens.

| Check | Result |
| --- | --- |
| [ISS to Moon](screens/navigation-iss-moon.png) | Both endpoints have markers during the flight. The [Earth–Moon overview](screens/navigation-lunar.png) also identifies the observer. The center separation at 2026-12-19 10:06:35 UTC is 376,587 km. |
| [Earth to Europa](screens/navigation-system.png) | The camera is about 712.15 million km from the destination. The [Jovian overview](screens/navigation-jovian.png) retains the Earth observer and shows Jupiter, Io, Europa and Ganymede. The Jupiter–Europa distance is 675,847 km at the same UTC and 673,020 km on June 19 at 10:06:35 UTC. |
| [Pause and return](screens/navigation-paused.png) | Pausing the camera preserves the flight progress while the clock resumes at 1×. The flight resumes at 3,600× simulation speed and returns to the Earth-relative view at the later time. The saved-view menu also restores a 0.5.1 pose. |

The ruler values check agreement with the app's ephemeris at a shared UTC. The [astronomy report](astronomy.md) describes the independent references and uncertainties. The [camera tests](../src/render/camera.test.ts) exercise redirection, pause, braking, obstacle avoidance, reduced motion and plane alignment. In three redirected flights, a 10 µs first step checks departure velocity against the last sampled motion during zoom, free flight and an active transfer. The relative velocity error limit is 0.5%. This derivative test uses a static reference scene and does not establish perceived smoothness at display frame rates. The [world tests](../src/render/worlds.test.ts) cover the lunar path, point-to-disk transitions, texture concurrency, fallback after a failed load and continuity of orbit guides.

The final focused run sent 46 wheel events in each direction with the ISS selected. The camera pulled back from 285 m to about 27.7 billion km and returned to within 10 cm of its initial position. The direction stayed within 0.0001 radians. The run sampled 286 frames per leg. The 95th percentile was 17.0 ms outward and 17.5 ms inward. The largest interval was 17.8 ms in each direction. The test also verified that hiding the interface retained the camera pose and projection shift.

### Short M4 benchmarks

The full regression run on December 23 measured seven scenes before the final velocity blend. The two satellite views drew 27,012 catalog points. The inner-planet scene advanced seven days per second. All 14 short samples averaged about 60 frames per second.

| Scene | 1080p FPS | 1080p p95 ms | 4K FPS | 4K p95 ms |
| --- | ---: | ---: | ---: | ---: |
| M51 | 60.00 | 16.8 | 60.00 | 16.8 |
| 2MRS | 60.00 | 17.2 | 60.00 | 16.8 |
| Pleiades | 60.00 | 16.9 | 60.00 | 16.8 |
| Saturn | 60.00 | 16.8 | 60.00 | 17.3 |
| Inner planets at 7 days/s | 60.00 | 16.8 | 60.00 | 17.4 |
| Satellite catalog | 60.02 | 17.6 | 59.98 | 17.7 |
| Satellite catalog with events | 60.00 | 17.7 | 60.02 | 17.7 |

### Reproduction and limits

The arm64 app in `build/0.6.0` passed strict deep signature verification. All 968 files in `dist` and five files in `desktop` matched their ASAR copies byte for byte. The runtime manifest matched after excluding the development scripts, private flag and development dependencies omitted by the packager. The bundled ICNS matched the generated icon. The local ad hoc signature has no Apple notarization.

Run `npm test` for the unit suite, `npm run check:navigation` for the focused Electron route and `npm run check:app` for the offline regression suite and benchmark. Each Electron run writes to the local `.qa` directory and uses a separate test profile. The tests disable external updates, native banners and external links. The 1080p and 4K samples use a hidden Electron window with the corresponding WebGL drawing buffers and 150 frame intervals per sample.

A wheel event sequence exercises the normal zoom handler. It cannot measure the feel of a physical trackpad. No first-time participant study or 30-minute thermal run was performed. These results do not establish continuous full-screen 4K performance, comprehension of the map by new users or Windows compatibility.

## ORBIT 0.5.1 · December 20, 2026

145 tests passed in 20 files on Apple M4 arm64. TypeScript, production build and formatting checks passed for the new code. The local 0.5.1 app passed strict code signature verification. All 967 distribution files and five desktop files matched their ASAR copies byte for byte. The executable is arm64. The app uses a local ad hoc signature and has no Apple notarization.

### Monitoring and offline behavior

The packaged 0.5.0 app retrieved both NOAA and GCN at 18:07 UTC. The first strategy fetched only six Circulars. Seven had appeared since the bundled sample, leaving a gap at GCN 46534. The 0.5.1 collector now reads all ten links in the public index. Its live run at 18:09:02 UTC retrieved GCN 46531–46540. Combining both acquisitions gave 13 IDs from 46528 to 46540, including [46534](https://gcn.nasa.gov/circulars/46534) and the earlier correction to [46528](https://gcn.nasa.gov/circulars/46528). The packaged snapshot was checked again after signing. The hourly collector can still miss larger bursts and older corrections.

The isolated Electron scenario uses packaged data from the same production build with external updates, native banners and external links disabled. It checked the default layout and the 890 × 600 minimum window, day and source filters, the edited Circular, subscriptions, one-off reminder creation and cancellation, and the camera and clock at the April 8, 2024 solar eclipse and April 15 first quarter. The renderer faces the Moon from the Earth side when selecting a phase. The system notification banner was left disabled. Delivery on this Mac was not verified.

[Feed](screens/events.png) · [Minimum window](screens/events-compact.png) · [Correction](screens/history.png) · [Reminders](screens/subscriptions.png) · [Calendar](screens/calendar.png) · [Solar eclipse](screens/eclipse.png) · [First quarter](screens/quarter.png).

The [adapter tests](../src/monitor/monitor.test.ts) exercise invalid data, failed updates, request pacing, real-time clock isolation, retry hints, storage failure, and independent source recovery. [Edition tests](../src/monitor/archive.test.ts) cover chronology, UTC date boundaries, rollover, overlap, dropping a single amended GOES start and rejecting an incomplete response. [Alerts](../src/monitor/alerts.test.ts) exercise deduplication, persistence across restart, category and flux filtering, paused time and reverse playback. [Calendar validation](calendar.md) records independent time comparisons and the limits of the model.

### Short M4 benchmarks

Each run used a hidden Electron window with the same 450 ms warmup, verified 1080p and 4K WebGL drawing buffers and 150 frame intervals per sample as in 0.4. The final run included 27,123 satellite points with the event panel open. A separate copy of ORBIT was running. The table shows the last complete pass. These measurements do not establish thermal endurance, full-screen 4K display performance or results on Windows.

| Scene | 1080p FPS | 1080p p95 ms | 4K FPS | 4K p95 ms |
| --- | ---: | ---: | ---: | ---: |
| M51 | 60.00 | 17.7 | 56.25 | 33.3 |
| 2MRS | 60.00 | 17.5 | 56.60 | 33.3 |
| Pleiades | 60.00 | 17.7 | 56.61 | 32.5 |
| Saturn | 59.98 | 17.7 | 55.57 | 33.2 |
| Inner Solar System at 604,800× | 60.00 | 17.6 | 54.24 | 33.4 |
| Satellites | 60.00 | 17.7 | 43.06 | 34.3 |
| Satellites and event panel | 55.53 | 33.3 | 43.70 | 34.3 |

An early run with only the satellite view reached 55.22 FPS at 1080p and 60.00 FPS at 4K. A second run with the panel open reached 60.00 and 60.02 FPS. [Earlier run with the panel](measurements-0.5.json) · [Final measurements](measurements-0.5.1.json) · [Event panel in monitoring mode](screens/events-monitor.png).

## ORBIT 0.4 · December 20, 2026

103 automated tests passed across 14 files on Apple M4 arm64. TypeScript, the production build and formatting checks passed. The Electron scenario completed twice with zero renderer errors after fixing the Alcyone selection issue. The local 0.4.0 bundle passed strict code signature verification. All 965 files in `dist` matched their packaged ASAR copies byte for byte, including the 32 deep-space assets compared against `public/deep`.

### Data and rendering

The tests check the OpenNGC selection, identifiers and signed values, unique 2MRS identifiers and positions, the distinction between an object and its host, and tangent-plane orientation. Each of the 21 catalog directions falls within its registered field and all field JPEG digests match the manifest. The test also covers stale texture callbacks, release on replacement and load failure. [Field tests](../src/render/deep.test.ts) · [OpenNGC tests](../src/astro/deep.test.ts) · [2MRS tests](../src/astro/redshift.test.ts).

The final [Electron check](../src/qa.ts) decoded all registered JPEGs, searched for NGC 5139, switched fields rapidly, verified image attribution with the controls hidden, toggled layers, selected M31 on the chart and restored its saved viewpoint. It opened M87* and Vela, selected the Pleiades cluster and Alcyone separately, checked the 43,507-point 2MRS draw, picked a galaxy, resolved its full survey ID and returned to the Solar System. The original stellar, planetary and satellite checks also passed.

The first run revealed that the M45 marker intercepted clicks on Alcyone. The stellar view now excludes conflicting cluster markers near the selected star from both drawing and picking. Selecting M45 explicitly gives its marker priority.

[Gallery](screens/deep.png) · [M51](screens/whirlpool.png) · [Orion](screens/orion.png) · [Andromeda](screens/andromeda.png) · [Corresponding chart](screens/chart.png) · [Galaxy distribution](screens/web.png). Each screen capture includes its image credit. The [manifest](../public/deep/fields/manifest.json) links the [Whirlpool](https://esahubble.org/images/heic0506a/), [Orion](https://esahubble.org/images/heic0601a/) and [Andromeda](https://esahubble.org/images/heic1112f/) releases to their credits. Previews are cropped and the sky views are projected with feathered boundaries. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

### Short M4 benchmarks

Each view had a 450 ms warmup and 150 frame intervals in a 1380 × 850 logical Electron window. The scenario verified the WebGL drawing buffer for each measurement. The table shows the last complete run. Frame synchronization limits the measured throughput to about 60 FPS. This test excludes prolonged panning, thermal endurance and a physical 4K monitor. [Raw measurements](measurements-0.4.json).

| View                                | 1080p FPS | 1080p p95 ms | 4K FPS | 4K p95 ms |
| ----------------------------------- | --------: | -----------: | -----: | --------: |
| M51 with Hubble field               |     60.02 |         17.6 |  60.00 |      17.5 |
| 2MRS, 43,507 entries                |     60.01 |         17.7 |  59.98 |      17.7 |
| Pleiades, 14,433 Gaia sources       |     60.00 |         16.8 |  60.00 |      16.8 |
| Saturn                              |     60.00 |         17.6 |  60.00 |      16.8 |
| Inner Solar System at 604,800×      |     60.00 |         17.7 |  60.02 |      17.7 |
| Satellite monitoring, 27,125 points |     59.98 |         17.7 |  60.00 |      17.7 |

## ORBIT 0.3 · December 19, 2026

The final local build passed 92 tests across 11 files on Apple M4 arm64. The Electron scenario completed twice with zero renderer errors. The arm64 app passed strict local code signature verification. All 884 files under `public/stars` were compared byte for byte with their packaged copies. The packaged app opened the stellar atlas and exposed the selected star, coordinates, field angle and controls through macOS accessibility. Screenshots in this report come from the Electron test window.

### Stellar data and motion

All 463,573 Gaia source IDs in the binary index map to the expected rows across 878 leaves. The tests decode every leaf, verify ordering and magnitude bounds, and exercise truncated input, retry, request coalescing, cancellation during panning, off-screen lookup, motion padding and eviction. The importer reproduced the binary files and manifest from cached TAP responses. [Streaming tests](../src/engine/gaia.test.ts) · [Coverage and format](stars.md).

The test fixtures use ESA Archive `EPOCH_PROP_POS` results at J2000 and J2100 for Proxima Centauri and Barnard's Star. The largest angular difference in the tangent plane was 0.028 mas after binary32 velocity and parallax packing. This comparison measures CPU agreement with the archive propagation model. Observational errors, long-term physical uncertainty and GPU precision are separate. [Reference values and tests](../src/astro/gaia.test.ts) · [Gaia DR3 transformations](https://gea.esac.esa.int/archive/documentation/GDR3/Data_processing/chap_cu3ast/sec_cu3ast_intro/ssec_cu3ast_intro_tansforms.html).

### Electron checks and short M4 benchmarks

The scenario opened the Pleiades, selected stars at their projected positions, changed the Gaia layer and magnitude cutoff, searched by full DR3 ID, checked Barnard's Star in 2100 and returned to Saturn. The final run also exercised drag direction, angular zoom, recentering, a bookmark and selection of a G ≈ 20.96 source outside the automatic cut. The remaining scenario covered the 0.2 Solar System, ISS and monitoring checks. In the Pleiades field, the final run retained 49,744 Gaia sources in 114 leaves and submitted 14,433 Gaia points plus the 28,495 HYG entries. The GPU clips points beyond the viewport.

![Pleiades in the Electron test window](screens/pleiades.png)

Each measurement used 150 frame intervals following a 450 ms warmup in the same 1380 × 850 logical window as 0.2. The scenario checked the actual WebGL buffer sizes. Synchronization capped the rate near 60 FPS. The first run averaged 59.60 FPS at 1080p and 59.22 FPS at 4K in the Pleiades field. The table shows the second run. These are short, settled-view measurements. Continuous high-speed panning, thermal endurance and a physical 4K display were outside this benchmark. [Raw measurements](measurements-0.3.json).

| Scene                   | WebGL buffer | Mean FPS | Mean interval |      P95 |
| ----------------------- | -----------: | -------: | ------------: | -------: |
| Pleiades, 1×            |  1920 × 1080 |    60.00 |      16.67 ms | 17.60 ms |
| Pleiades, 1×            |  3840 × 2160 |    60.00 |      16.67 ms | 17.60 ms |
| Saturn with rings, 1×   |  1920 × 1080 |    60.00 |      16.67 ms | 17.60 ms |
| Saturn with rings, 1×   |  3840 × 2160 |    60.02 |      16.66 ms | 17.60 ms |
| Inner planets, 7 days/s |  1920 × 1080 |    59.99 |      16.67 ms | 17.60 ms |
| Inner planets, 7 days/s |  3840 × 2160 |    60.00 |      16.67 ms | 17.60 ms |
| Monitoring, 1×          |  1920 × 1080 |    60.00 |      16.67 ms | 17.60 ms |
| Monitoring, 1×          |  3840 × 2160 |    60.02 |      16.66 ms | 17.60 ms |

## ORBIT 0.2 · December 19, 2026

The build was tested on Apple M4 arm64, macOS 26.7.3, Node 24.14.0, Electron 45.8.2, Three.js 0.187.0, and WebGL 2.

### Scientific core and scene

All 79 Vitest tests in nine files passed, including 42 tests from the previous release.

- The tests compare 36 six-component Horizons vectors across three dates. The largest angular residual was 15.16″ for planets relative to the Sun and 84.05″ for the Galilean moons relative to Jupiter. A separate CSPICE comparison of 33 axes at one epoch found a maximum of 0.01662″. [Method and per-body residuals](planets.md).
- For seven objects, the tests use 4,093 Horizons midpoints held out from the interpolation. The largest heliocentric position residual was 82.93 m. This measures interpolation error for the specified tables. Physical position uncertainty depends on the JPL solution and epoch. [Dates, methods, and limitations](visitors.md).
- Scene tests check body positions and orbit centers after transforming to scene coordinates, local positions of shadow-casting bodies, both open endpoints of the Voyager 1 trajectory, and removal of the trajectory outside coverage. A camera test compares the same flight in a fixed frame and a frame rotating at seven simulated days per second.

### Electron application check

`npm run check:app` builds the app and runs it in a hidden Electron window with a separate profile. Catalog network updates are disabled in this test. The scenario checks selecting destinations in the atlas and search, loading all 11 new maps, toggling rings, choosing planets by clicking points, accelerated time, selecting Vesta with labels off, and returning to comet 67P after seeking to 2039. It also checks ISS tracking and model loading, monitoring, transitions to the Moon and Sun, and cinema mode.

![Jupiter system in the app](screens/jovian.png)

### Short M4 benchmarks

Each measurement covers 150 `requestAnimationFrame` intervals after a 450 ms warmup. The scenario verifies the actual WebGL drawing buffer dimensions. The monitoring batch includes 27,138 positions from 27,289 CelesTrak records. The background contains 28,495 stars. [Raw measurements](measurements-0.2.json).

| Scene                   | WebGL buffer | Mean FPS | Mean interval |      P95 |
| ----------------------- | -----------: | -------: | ------------: | -------: |
| Saturn with rings, 1×   |  1920 × 1080 |    60.00 |      16.67 ms | 17.00 ms |
| Saturn with rings, 1×   |  3840 × 2160 |    60.00 |      16.67 ms | 17.20 ms |
| Inner planets, 7 days/s |  1920 × 1080 |    60.00 |      16.67 ms | 16.80 ms |
| Inner planets, 7 days/s |  3840 × 2160 |    60.00 |      16.67 ms | 17.10 ms |
| Monitoring, 1×          |  1920 × 1080 |    60.00 |      16.67 ms | 17.50 ms |
| Monitoring, 1×          |  3840 × 2160 |    60.00 |      16.67 ms | 17.40 ms |

These results apply to the short test run. Synchronization capped the rate near 60 FPS. Results vary between runs. In a preliminary run, monitoring at 3840 × 2160 averaged 45.92 FPS. The window measured 1380 × 850 logical pixels. Physical output to an external 4K display, sustained load, and RTX 3060 performance remain untested.

## ORBIT 0.1 archive · December 19, 2026

Test environment was Apple M4 arm64, macOS 26.7.3, Node 24.14.0, Electron 45.8.2, Three.js 0.187.0, and WebGL 2.

### Scientific core and controls

All 42 Vitest tests in five files passed. They covered UTC and TT, reference frame transformations, stellar motion, ephemerides, shadows, orbital data and updates, interpolation, and time playback. [Ephemeris validation](astronomy.md) · [SGP4 validation](satellites.md).

- The largest angular residuals across three JPL Horizons DE441 epochs were 0.972″ for the Sun and 3.181″ for the Moon. The residuals apply to the checked times.
- For five Vallado reference states of objects 5 and 4632, the position difference through the millisecond-resolution `Date` interface was at most 3.58 m. This compares computational implementations.
- The catalog layer test verifies that warmed-up interpolation of the ISS trajectory differs from direct SGP4 by less than 2 m at ±1×, ±30×, and ±60×. Accuracy of the orbital elements themselves falls outside this comparison.

### Application check

`npm run check:app` runs the local Vite production build in a hidden Electron window with background throttling disabled. The network GP update is disabled during the test. The check covered five textures and 28,495 stars, NORAD 25544 search, ISS tracking and close-up, pausing, returning to system time, monitoring, and transitions to cinematic mode, the Moon, and the Sun. A separate check on the ad hoc signed desktop build confirmed it launched and that macOS window controls were available. The integrated Electron scenario captured the screenshots.

![Monitoring and diagnostics](screens/monitoring.png)

The run around 10:06 UTC passed 27,145 computed positions from 27,289 CelesTrak records to the GPU batch. The number of points on screen depends on the field of view and planetary occlusion. Both measurements used monitoring at 1×. The scenario checks the actual WebGL drawing buffer dimensions and point batching. After resizing it warms up for 450 ms, then measures 150 `requestAnimationFrame` intervals. [Raw JSON measurements](measurements.json).

| WebGL buffer | Mean FPS | Mean interval |      P95 |
| ------------ | -------: | ------------: | -------: |
| 1920 × 1080  |    60.00 |      16.67 ms | 17.50 ms |
| 3840 × 2160  |    60.01 |      16.66 ms | 17.60 ms |

Synchronization capped the rate at about 60 Hz. This short render test varied the 3D buffer size in a window of 1380 × 850 logical pixels. GPU command duration and physical output to an external 4K display require separate checks. Windows and RTX 3060 testing and sustained thermal and power measurements remain open.

### Fixes made during validation

- Added the missing logarithmic depth declaration to the shaders. The resource loading policy allows local fonts and textures from GLB.
- Fixed overlap between the timeline and the planetary disk, a jump when starting a seek, and incorrect lunar lighting caused by mixing a unit direction with a distance.
- Spacecraft use camera-local coordinates. On date changes, old points are hidden pending recalculation. The selected spacecraft is propagated directly and full catalog display is limited to 60× speed.
- The catalog update check uses a saved catalog, fault cases, and test responses. The check observed the provider's two-hour interval between live GP requests.
