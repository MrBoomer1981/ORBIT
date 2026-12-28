# ORBIT 0.5.1 navigation baseline

The three flight legs had **zero visible body labels across 324 sampled frames**. On the way to the Moon, the camera turned 84° while the destination card already said «Луна». At the midpoint the Earth was partly outside the top edge of the frame. The camera had no pointer to the station or the Moon.

These are observations from an automated run. No participant was present to identify a last recognizable landmark or an instant of disorientation.

## Reproduction

The run used a hidden Electron window on Apple M4 arm64 with a fresh test profile and external updates disabled. The original source snapshot rebuilt to the same 967 distribution files and five desktop files as the 0.5.1 ASAR, checked byte for byte. Only the test driver in the isolated copy was replaced to exercise these routes and record camera state.

Set the simulation to **2026-12-19 10:06:35 UTC** and pause. Use the bundled CelesTrak snapshot dated 09:20:06 UTC on the same day. Select «Наука», leave labels, tracks and orbits enabled, and keep the default 38° vertical field of view. The window measured 1380 × 850 logical pixels with a 2208 × 1360 drawing buffer. Allow the camera to settle after each action.

1. Search for NORAD 25544. From 4,300 km away the «МКС» label is visible. Click «К станции» and wait for the station model at 285 m. The projected label disappears. Choose the Moon in the bottom shortcut row. After arrival press «Орбиты».
2. Search for «Земля». Open «Система» and choose «Система Юпитера». After arrival, identify Jupiter and the four Galilean moons by their labels. Choose Europa in the bottom row. After arrival press «Орбиты».

## Recorded transitions

| Leg | Programmed duration | Frames with labels / sampled | Camera rotation | Selected on arrival |
| --- | ---: | ---: | ---: | --- |
| ISS close view → Moon | 1.55 s | 0 / 93 | 83.9° | Moon |
| Moon → «Орбиты» | 2.45 s | 0 / 147 | 42.1° | Inner planets |
| Earth → Jupiter system | 2.45 s | 0 / 142 | 108.7° | Jupiter system |
| Jupiter system → Europa | 1.55 s | 0 / 89 | 82.8° | Europa |
| Europa → «Орбиты» | 1.55 s | 0 / 91 | 82.8° | Jupiter system |

Each animation frame with `Flight.rolling` true was sampled for projected `#markers [data-target]` elements with a layout rectangle. This excludes the object card, celestial points and shortcut icons. Rotation is the shortest angle between the initial and settled camera quaternions, including roll. Frame counts depend on rendering and capture timing.

- **ISS to Moon.** At 50.54% progress the readout showed 218,582 km. The moving camera pivot was 221,608 km away and the lunar center was 245,320 km away. The readout sampled the moving pivot at a slower cadence than the renderer. «Орбиты» subsequently moved from 7,081 km around the Moon to a Sun-centered view at 6.66 au. The Moon dropped out of the labels and selection.
- **Earth to Europa.** Midway to Jupiter the card identified the Jupiter system while the scene showed unlabeled planetary orbits. All five Jovian labels appeared together on arrival. They disappeared again on departure for Europa. Near the midpoint of this second leg Jupiter remained visible and the readout showed 4.80 million km. The camera was 3.82 million km from Europa. Pressing «Орбиты» at Europa changed the selection back to the Jupiter system.

## Fixed graphics references

The same paused instant, window, default layers, exposure 1, vertical field of view 38° and zero roll were used with the interface hidden. Each view settled for 2.5 seconds after applying its 0.5.1 camera pose. Longitude and latitude below use the local `Flight.pose()` convention in radians. The phase angle is measured at the body between the Sun and the camera.

| Capture | Body | Longitude | Latitude | Center distance, km | Phase |
| --- | --- | ---: | ---: | ---: | ---: |
| [saturn-edge](screens/baseline-0.5.1/saturn-edge.png) | Saturn | −2.244306125 | 0 | 420,091.739 | 39.00° |
| [saturn-top](screens/baseline-0.5.1/saturn-top.png) | Saturn | −2.244306125 | 1.569796327 | 420,091.739 | 98.78° |
| [saturn-back](screens/baseline-0.5.1/saturn-back.png) | Saturn | −0.086161821 | 0.146396083 | 420,091.739 | 162.00° |
| [earth-terminator](screens/baseline-0.5.1/earth-terminator.png) | Earth | 2.052849333 | 0 | 25,996.546 | 90.00° |
| [moon-grazing](screens/baseline-0.5.1/moon-grazing.png) | Moon | 2.050361266 | 0 | 7,081.441 | 90.00° |

In the edge-on view the ring shadow crosses Saturn with no resolved ring extension outside the disk. In the Earth view the ISS track remains visible with the interface hidden.

The local, Git-ignored directory `.qa/baseline-051/.qa/` contains 18 PNG captures, their smaller previews and `report.json` with full poses, sampled positions, camera quaternions, labels and settings. The run logged no renderer errors. The isolated test driver is in `.qa/baseline-051/src/qa.ts`.
