# PROJECT ORBIT — Scientific Cinematic Universe

This specification records the original product requirements. Release status and implementation milestones are tracked in the Russian development plan. [План разработки](development-plan.md).

## 1. Product concept

Build a high-performance interactive 3D application for exploring and monitoring the observable universe. Use real scientific data and aim for cinematic image quality.

Use NASA Eyes as a benchmark for scientific accuracy, OpenSpace for scalability, SpaceEngine for visual detail and atmosphere, and satellite monitoring systems for functionality. Create an original visual style, architecture, and user experience with a modern, minimal interface.

The application should give users a sense of presence in space that goes beyond a conventional sky chart, educational demo, or basic planet viewer.

## 2. Core principles

Give equal weight to scientific and mathematical accuracy, photorealistic cinematic graphics, and scalable performance. Preserve accuracy when making visual choices and keep detail proportional to its performance cost. Use scientific sources wherever available and label observations, mathematical predictions, reconstructions, and illustrations according to their provenance.

## 3. Spatial scope

The architecture must support continuous travel through these scales.

- Planetary surfaces
- Low Earth orbit
- Near-Earth space
- Earth–Moon system
- Solar System
- Interstellar space
- Nearby star systems
- Milky Way
- Other galaxies
- Galaxy clusters
- Large-scale structure of the observable universe

Transitions must be smooth and require no app reload. Load relevant data asynchronously.

## 4. Scientific data sources

Use verified, openly accessible sources. Review each source's documentation, data formats, license, API limits, and terms for commercial use.

| Source                 | Purpose                                      |
| ---------------------- | -------------------------------------------- |
| NASA JPL Horizons      | Ephemerides of celestial bodies              |
| NASA NAIF SPICE        | Space mission geometry and trajectories      |
| CelesTrak              | Orbital parameters for satellites and debris |
| ESA Gaia               | Stellar coordinates and properties           |
| NASA Exoplanet Archive | Exoplanet catalog                            |
| NASA / USGS            | Planetary textures and terrain               |
| Minor Planet Center    | Asteroids and comets                         |
| NOAA GOES              | Current Earth imagery                        |
| NASA EPIC              | Earth images                                 |
| AAVSO                  | Stellar brightness variations                |
| ZTF / Lasair           | Astronomical events                          |
| NASA GCN               | Timely astronomical alerts                   |
| SatNOGS                | Radio observations of satellites             |

Each object must carry an identifier, data source, last update time, data type, coordinate frame, freshness status, and uncertainty when available.

## 5. Scientific and mathematical core

Implement astronomical calculations independently of the rendering engine.

- Calculate positions of celestial bodies for a given instant.
- Propagate satellite orbits using SGP4 and compatible elements, including TLE and OMM.
- Compute speeds, distances, and orbital trajectories.
- Model planetary spin and orient rotation axes correctly.
- Compute the direction and position of the Sun relative to objects.
- Determine illuminated and shadowed areas and calculate eclipses.
- Account for stellar proper motion where measured.
- Support multiple reference frames and transformations between them.

Handle ICRF, TEME, ECI, ECEF/ITRF and the UTC, TT, and TDB time scales where appropriate. Use double precision or coordinate representations designed for multiple scales. Use established scientific libraries when available. Model geometric positions and light-time-corrected apparent positions separately. Validate against NASA JPL Horizons and standard SGP4 test vectors.

## 6. Rendering engine

Compare OpenSpace, Unreal Engine 5, Gaia Sky, CesiumJS, Three.js with WebGPU, and other suitable engines before implementation. Prioritize a desktop app with a path to additional platforms. Base the choice on working prototypes. Evaluate visual quality, performance, astronomical scales, coordinate precision, GPU support, asset streaming, extensibility, and license terms. Reuse an existing renderer unless a custom low-level engine is justified.

## 7. Planet rendering

Represent each planet as a full 3D object with these capabilities.

- Real imagery from satellites
- Adaptive surface detail
- Elevation maps and terrain where available
- Physically correct lighting
- Atmospheric scattering, including Rayleigh and Mie scattering for suitable models
- Cloud layers and Earth's city lights at night
- Day–night terminator and planetary shadows
- Planetary rings and their shadows
- Realistic eclipses
- HDR rendering, appropriate tone mapping, and adjustable exposure

Support high-resolution textures with tile streaming where warranted. Load textures at the resolution needed by the view. Use current cloud imagery when available and label archival imagery with its date or status.

## 8. Stars and deep space

Use measured star catalogs. When available, use spatial position, distance, magnitude, color index, temperature, luminosity, proper motion, and radial velocity.

Visualize star systems, star clusters, nebulae, pulsars, black holes, galaxies, galaxy clusters, and the large-scale structure of the universe. Limit procedural generation to visual reconstructions, filling unknown details, and dedicated simulation modes. Clearly identify procedural objects as modeled content.

## 9. Satellite monitoring

Display tens of thousands of cataloged satellites and other Earth-orbiting objects. For the selected object, show its name, NORAD ID, type, country or operator when available, altitude, speed, coordinates, orbital inclination, period, apogee, perigee, trajectory, and the last update time of its orbital parameters.

Support search, grouping, filters, following a selected object, predicting positions, and displaying orbits and their past and predicted segments. Include a dedicated ISS observation mode.

Categories include space stations, Starlink, navigation satellites, weather satellites, scientific spacecraft, communications satellites, debris, and other cataloged objects.

For real-time playback, calculate positions locally from current orbital parameters and refresh those parameters separately. Label propagated positions as calculations and reserve telemetry labels for direct measurements.

## 10. Cinematic quality

Aim for the look of a space documentary. Use realistic planet colors and stellar brightness, a deep black sky, physically grounded contrast, soft atmospheric transitions, restrained optical effects, and minimal UI. Use glow, neon lines, lens flares, and blur sparingly.

Where justified, use physically based rendering, HDR, bloom, volumetric scattering, temporal anti-aliasing, dynamic exposure, physically based atmospheres, GPU particles, adaptive rendering, and temporal upscaling.

## 11. Camera

Provide these camera modes.

| Mode            | Behavior                                                                                                         |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Free Flight     | Move freely through 3D space.                                                                                    |
| Orbit           | Orbit the selected object.                                                                                       |
| Follow          | Track a satellite, planet, or spacecraft.                                                                        |
| Surface View    | Observe space from a planetary surface.                                                                          |
| Spacecraft View | Observe from a spacecraft's position. Label the viewpoint as virtual when actual spacecraft attitude is unknown. |
| Cinematic Tour  | Fly automatically between objects with cinematic camera moves.                                                   |

Support smooth acceleration and deceleration, adaptive travel speed, stable motion, continuous transitions between scales, automatic focusing, field-of-view control, a hideable interface, and saved viewpoints.

## 12. Time controls

Use one timeline throughout the simulation. Display UTC and provide real-time playback, pause, faster and slower rates, seeking into the past and future, date entry, and return to the present.

Replay historical trajectories within archive coverage. Identify future positions as predictions and communicate the uncertainty of long-range forecasts.

## 13. Performance

Design the architecture for performance with the following techniques.

- Level of detail, GPU instancing, frustum culling, spatial indexing, and octrees
- Floating origin, camera-relative rendering, and hierarchical coordinate frames
- Asynchronous loading, asset streaming, multithreaded computation, and GPU acceleration
- Caching, adaptive resolution, texture compression, and video memory management
- Draw batching and automatic limits on visual detail

Use points or instancing for distant stars and satellites. Load detailed models as the camera approaches.

The first version's reference configuration in the original specification is an RTX 3060, 16 GB of RAM, and an SSD. Measure against these targets.

| Scenario                             | Target                                   |
| ------------------------------------ | ---------------------------------------- |
| Typical near-Earth scene at 1080p    | 60 FPS                                   |
| 4K with appropriate quality settings | At least 30 FPS                          |
| Simplified satellite representation  | At least 20,000 satellites               |
| Large star catalogs                  | Streaming support                        |
| Asset loading                        | Responsive UI without prolonged blocking |

Provide built-in diagnostics for FPS, frame time, object count, RAM and VRAM use, and data loading status. [Measured results for Mac M4](validation.md).

## 14. User interface

Give the 3D scene most of the screen and use a restrained interface with clean typography, translucent panels, neutral colors, and smooth animation.

Provide global object search, selected-object information, a timeline, camera controls, layer toggles, graphics quality settings, favorites, a space event feed, a scale readout, and fullscreen mode.

## 15. Display modes

All modes share the same scientific and mathematical core.

| Mode       | Features                                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Scientific | True object scale and physical distances, scientific properties, orbit lines, coordinates, data sources, and visualization of known uncertainty. |
| Cinematic  | Highest visual detail, cinematic camera, artistic exposure, hideable technical overlays, and realistic lighting.                                 |
| Monitoring | Current object positions, trajectories, filters, space events, and data-update status.                                                           |

## 16. System architecture

Keep the mathematical core independent of the interface and rendering implementation. A new data source should be addable without reworking core components.

| Module             | Responsibility                          |
| ------------------ | --------------------------------------- |
| Astronomy Engine   | Astronomical calculations               |
| Orbital Engine     | Satellite propagation                   |
| Coordinate Engine  | Reference frames and scales             |
| Rendering Engine   | Visualization                           |
| Data Engine        | Data retrieval and normalization        |
| Asset Engine       | Texture and model management            |
| Camera Engine      | Camera control                          |
| Time Engine        | Simulation clock                        |
| Monitoring Engine  | Event monitoring                        |
| User Interface     | User controls and information           |
| Cache Engine       | Caching and offline data                |
| Diagnostics Engine | Performance measurement and diagnostics |

## 17. Errors and missing data

When an external source becomes unavailable, keep the app running from the last validated cache. Display the data's date and retry at reasonable intervals. If real data is unavailable, show its availability status and avoid filling the gap with invented values.

| Status        | Meaning                |
| ------------- | ---------------------- |
| Observed      | Measurements           |
| Calculated    | Computed values        |
| Predicted     | Forecasts              |
| Reconstructed | Reconstructed data     |
| Illustrative  | Artistic visualization |
| Stale         | Outdated data          |

## 18. Extensibility

The architecture should accommodate live space video, dynamic wallpapers for Windows and Android, virtual spacecraft windows, VR, scientific analytics, an AI assistant, astronomical anomaly detection, space event notifications, custom catalogs, cinematic video recording, and planning virtual space journeys. These are optional extensions beyond the required MVP.

## 19. Development plan

The stages from the original specification and the engineering backlog are maintained in Russian. [План разработки](development-plan.md).

## 20. Acceptance criteria

The first version is successful when it meets these criteria.

- Earth looks realistic from different viewpoints and distances.
- Lighting reflects the selected time.
- Satellite positions come from real orbital elements.
- Calculations pass checks against reference data.
- Camera movement is smooth without visible jitter.
- The interface distinguishes scientific data from artistic visualization.
- Measurements confirm performance targets.
- New objects load without restarting the application.
- The interface stays out of the way while exploring.
- Individual API outages are recoverable.
- The architecture can scale to the Solar System and the Milky Way.

## 21. Implementation requirements

Deliver a working application that draws on systems architecture, computer graphics, scientific data, and high-performance computing. Use real datasets for object placement and monitoring. The result should let the user explore space directly with convincing imagery and movement grounded in the data.

Research engines and sources, choose the stack and justify the renderer, verify source access, design the architecture, and identify engineering risks. Set up the repository and implement the first functional release. Run the application, validate accuracy and performance, fix issues found in testing, and document launch and extension procedures.

Make engineering decisions consistent with the core principles and document material departures from the specification. [План разработки](development-plan.md).
