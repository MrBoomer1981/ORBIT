# NOAA GOES solar flares

ORBIT reads the [seven-day flare list](https://services.swpc.noaa.gov/json/goes/primary/xray-flares-7-day.json) from NOAA's Space Weather Prediction Center (SWPC). An HTTPS GET returned HTTP 200 without credentials on December 20, 2026. The [bundled copy](../public/events/noaa.json) records retrieval at 13:13:57 UTC. The server reported a last modification at 13:11:59 UTC. The sample contains 28 GOES-18 events, 23 of class B and five of class C. The strongest was C5.2 at 23:51 UTC on December 13.

## What the times and values mean

The [SWPC X-ray product guide](https://www.spaceweather.gov/products/goes-x-ray-flux) describes how GOES XRS measurements in the 0.1–0.8 nm band produce flare reports. The automatic detector looks for a rapid rise over four minutes. SWPC can also enter events manually. The peak is the minute with the highest flux. The reported end corresponds to decay halfway from the peak to the background level. These times describe observations near Earth. ORBIT uses the UTC peak time as reported, with no light-time adjustment.

The [flare class scale](https://www.spaceweather.gov/phenomena/solar-flares-radio-blackouts) assigns A, B, C, M and X to nominal thresholds of 10⁻⁸, 10⁻⁷, 10⁻⁶, 10⁻⁵ and 10⁻⁴ W/m². The [adapter](../src/monitor/noaa.ts) retains the source class and the original `max_xrlong` value in W/m². The detail panel converts the value to µW/m² and rounds it to four significant figures. An active report can still change and a missing end time remains unknown.

SWPC supplies no unique event number in this response. ORBIT keys each event by the reported start time in UTC milliseconds, so a revised peak can keep its identity. An amendment to the start itself can produce a new ID. The feed supplies neither individual error bars nor flare coordinates. Opening the Sun provides context only. This product alone cannot establish the site of an eruption or forecast its effects.

## Freshness and validation

An interval without reported flares can be genuine. Calibration gaps and eclipses can also interrupt measurements. The latest peak in this sample was at 21:16 UTC on December 18, almost 40 hours before retrieval. A successful check establishes when ORBIT retrieved the list. It does not show uninterrupted observation coverage.

The parser accepts an empty JSON array. For populated lists it validates UTC dates, ordered unique starts, peak and end chronology, satellite number, reported class and positive peak flux before returning any events. It allows 15 minutes of cache lag at the seven-day boundary and five minutes of clock skew at retrieval. These are ORBIT tolerances. An invalid row rejects the response as a whole.

To refresh the local snapshot, run `node tools/noaa.mjs` with Node.js 24 from the project root and update the sample metadata above. Run `npx vitest run src/monitor/noaa.test.ts` to check the adapter and local records.

## Access and attribution

The service returned `Cache-Control: max-age=60`. [SWPC's appropriate use guidance](https://testbed.spaceweather.gov/disclaimer) asks clients to respect the product update cadence, request only needed data and leave at least a minute between retries when a service is unavailable. The guidance sets no fixed total daily quota.

NOAA/NWS/SWPC supplies the observations. These US government measurements are public domain. The [NWS data terms](https://www.weather.gov/disclaimer) permit lawful reuse, including commercial use, subject to the stated conditions and any separate third-party rights. Keep attribution, preserve public-domain status and avoid suggesting government endorsement. ORBIT selects fields, formats labels and calculates display units independently. ORBIT notifications are informational and carry no guarantee of timely delivery.
