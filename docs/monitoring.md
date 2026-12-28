# Event monitoring in ORBIT 0.5

Press **E** or click the calendar in the header. Satellite monitoring also displays a shortcut with the most recent report. All dates in the panel are UTC. The section opens on the feed by default and on the inbox when there are unread notifications.

## Feed and analytics

| Provider                        | Meaning of one record                                | Automatic interval | Coverage per successful check                         |
| ------------------------------- | ---------------------------------------------------- | ------------------ | ----------------------------------------------------- |
| [NOAA SWPC GOES](noaa.md)       | Solar flare, sorted by observed X-ray flux peak      | 15 min             | Rolling seven-day list                                |
| [NASA GCN](gcn.md)              | Preliminary Circular, sorted by publication time     | 60 min             | First ten numbered reports from the public Atom index |
| [Astronomy Engine](calendar.md) | Calculated phase, eclipse, conjunction or opposition | Local              | 90 days per calendar query within 1800–2200           |

The chart covers seven UTC calendar dates ending at the newest available retrieval. The last day can be incomplete. Each column counts distinct **records** in the local archive, using the latest edition of each ID. Several Circulars can describe one transient. A dash means no collected records. Missing measurements or reports can produce gaps. An empty column cannot establish physical inactivity. The maximum uses the GOES peak flux in that chart window. The list also includes older archived records. Select a column to limit it to that UTC day and select it again to clear the filter.

The calendar starts on the simulation date. The date field, previous and next buttons and **Today** («Сегодня») change the lookup without moving the scene. Choosing an event pauses the simulation at its UTC instant. A solar eclipse points the Earth view toward the intersection of the lunar shadow axis with a sphere of equatorial radius, or toward the nearest approach for grazing events. Lunar phases and eclipses face Earth. The camera gives an orbital close-up. The shader estimates direct sunlight separately at each lunar surface point, with an ellipsoidal Earth limb and no atmospheric refraction. Local visibility, contact times and the appearance of a refracted red Moon are outside this model.

A flare opens the illustrated Sun at peak time. Its location on the disk is unknown. A Circular can move the clock to publication time and leaves the camera target unchanged wherever that target remains available. The desktop source button opens only a validated numbered GCN URL or the NOAA product page in the default browser. The browser build displays the address for copying.

## Ingestion, freshness and history

Only the Electron main process contacts the fixed HTTPS source endpoints. The [transport](../desktop/feeds.cjs) omits credentials, rejects redirects, bounds each response at 1 MiB and sets a 35-second timeout for a provider batch. GCN records are requested sequentially. The IPC bridge accepts a provider ID. Neither provider receives search terms, reminder choices, object selections or user identifiers from ORBIT.

[EventMonitor](../src/monitor/monitor.ts) loads the most recent validated local or bundled archive for each source and checks each provider independently. Manual refresh and restarts respect a minimum gap of half the normal interval. Rate limits and server-provided retry dates can extend this gap. Missing or restricted products pause requests for at least 24 hours. Successful contact updates the retrieval timestamp even during a quiet interval. After three normal polling intervals the panel marks data stale. Errors and the last usable retrieval time remain visible. A failed submission cannot replace the last valid archive. Offline mode uses the packaged samples and any newer local history.

The [archive](../src/monitor/archive.ts) keeps complete normalized editions in newest-first order. It retains the latest response plus older entries within 30 days of retrieval, up to 1,200 editions per source. Each source is saved by one local storage write under `orbit:monitor:v1:`. An invalid cache falls back to the bundle. If storage is unavailable or full, new data remains in memory and the panel reports the problem.

The history tab distinguishes imported records, newly encountered IDs, later editions and source-reported edits. A change to a previously collected ID preserves the earlier values for comparison. An edit that predates first import has a time and version where supplied, with no fabricated prior content. GCN publication and edit dates differ from ingestion times. IDs leaving a short window remain historical records. A changed SWPC start time can create a second ID. The app rejects an empty flare response while previously reported starts remain well inside coverage. It also rejects a loss of more than one such record when fewer than 80% of the expected count remain. This is a local completeness check. It cannot certify uninterrupted source coverage.

## Personal notifications

All subscriptions and macOS banners start disabled. Settings include GOES thresholds (all, C1.0, M1.0 or X1.0), GCN, three calendar categories and individual reminders. The lead time is 15 minutes, one hour, six hours or one day. The scheduler checks the system clock every 30 seconds and on return to the foreground. A reminder fires once in the lead window, up to the event instant. Sleep, background throttling and time spent outside ORBIT can delay or prevent delivery. There is no separate background service.

The first import stays silent. New reports need an active subscription and a publication or peak time since subscription. Changed editions can also trigger a message. The time limit for both is 24 hours, using the revision time for a changed report when available. The inbox retains the latest 100 notices and up to 100 individual reminders. Calendar and one-off subscriptions to the same event share an ID. The scheduler consults recent deliveries before announcing a reminder. Accelerating or reversing the scene cannot trigger reminders.

The app groups announcements received within 2.2 seconds. It keeps individual entries in ORBIT even if a banner fails. Optional macOS delivery uses the [Electron main-process Notification API](https://www.electronjs.org/docs/latest/api/notification). The OS controls permissions and display. Clicking a banner opens the inbox. The local ad hoc build has no Developer ID or notarization. Automated tests suppress system banners and external navigation.

[Feed adapter tests](../src/monitor/monitor.test.ts) · [Archive tests](../src/monitor/archive.test.ts) · [Reminder tests](../src/monitor/alerts.test.ts) · [Calendar reference checks](calendar.md)
