# Ride files on a real map

GOCARMO Ride's ride files (`.fit`, `.tcx`, `.gpx`, and the FIT file sent to
Strava) carry GPS positions. In the original project they sit in the sea
south of Mallorca, so Strava shows a track on open water. This fork moves
them, **only in the files**, onto land:

- **Lanzarote Lava 180** goes back to the real roads it was made from.
- **Every invented route** lands in open countryside of the Alentejo, south
  and east of Évora (Portugal), each at its own spot.

The activity is still a virtual ride (Strava `sport_type=VirtualRide`, FIT
sub-sport "virtual activity", GPX `<type>VirtualRide</type>`), so it is not
matched to real-world segments. A class in the studio has no positions and
no map, as before.

The code is `client/public/js/route/realMap.js`; the tests are
`client/test/realMap.test.js`.

## What the game keeps, and why

Upstream places its virtual world with `client/public/js/route/geo.js`:
route coordinates are metres east and north of **39.0° N, 2.6° E** (open
sea about 35 km south of Mallorca), or of a route's own `geo` (Lanzarote
Lava 180: **38.0° N, 2.6° E**). Its note says never to move that origin,
because rides already uploaded would no longer line up with new ones.

What that origin holds up, checked in the code:

- **Rides already on Strava and elsewhere.** A ride on the same route lands
  on the same track. Moving the files breaks this once: rides uploaded
  before this change stay in the sea, new ones are on land. That is the
  owner's decision; it is not repeated.
- **Positions saved in the browser.** Every sample of a ride stores the
  latitude and longitude the game computed (`main.js`, `toLatLon` with the
  route's `geo`). The autosave keeps those samples, and the ride image turns
  them back into route metres to draw the ridden track on the route
  (`view/rideCardModel.js`, `rideTrack` with `fromLatLon`). Moving the
  origin inside the game would have drawn a ride saved before the change in
  the wrong place.
- **Not records.** Best laps (ghost lap), splits and laps are kept by route
  and metres along it (`route`, `routeM`), not by position. The server
  passes `geo` through and stores no positions.

So the game is left exactly as upstream has it: the samples, the autosave,
the ride image, the world origin and every route's `geo` are unchanged.
The move happens when a file is written: `RideRecorder.toFit`, `toTcx` and
`toGpx` take the ride's `routeId` (the route the ride started on; `main.js`
passes it for every download and for Strava) and write copies of the
samples with real-map positions. Without `routeId` they write the positions
as recorded, as upstream does.

Within one ride every position is recorded around the same origin: routes
of the shared valley map all use the world origin, and Lanzarote has no
network to turn off onto. A rider who turns onto another valley road keeps
the spot of the route they started on, so the track stays in one piece.

## How a position is moved

For each recorded position:

1. back to the route's metres: `fromLatLon(lat, lon, frame)`, where `frame`
   is the origin the game recorded with (the route's `geo` or the world
   origin) — the exact inverse of what the game did;
2. onto the real map: `toLatLon(x − at.x, y − at.y, place)`, the same local
   projection (equirectangular around `place`, on the sphere Strava
   measures with), so the route keeps its shape and size.

### Lanzarote Lava 180

The route was made with `tools/gpx-route.mjs` from
`routes/sources/lanzarote-lava-180.gpx` (OpenStreetMap roads, Copernicus
elevation). That tool projects the GPX around its **first trackpoint,
28.920799° N, 13.662874° W** (`projectTrack` in `route/gpxImport.js`), with
no scaling; the route's `(0, 0)` is that point. So `place` is that
trackpoint and `at` is `(0, 0)`: step 2 is the exact inverse of how the
route was built.

Measured on a ride every 25 m round the whole loop (7,183 points), the
distance from each exported position to the source GPX track: median
0.07 m, 99 % under 0.54 m, worst 2.07 m (where the route tool smoothed a
corner). The test requires under 10 m. Elevation is the game's own.

The notice the Lanzarote data asks for is unchanged: the GPX `<desc>` and the
TCX `<Notes>` carry it, and the server adds it to the Strava description
(`ROUTE_DATA_CREDIT` in `client/public/js/view/rideCardModel.js`, word for
word):

> © OpenStreetMap contributors, ODbL · Elevation produced using Copernicus
> WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH
> 2014-2018 provided under COPERNICUS by the European Union and ESA; all
> rights reserved

The road geometry is © OpenStreetMap contributors, under the Open Database
Licence (https://www.openstreetmap.org/copyright). A `.fit` file has no text
field for this notice; a hand-uploaded `.fit` relies on the credit in the
game, the ride image and this repository.

The spots for the invented routes were chosen during development with
OpenStreetMap-derived water polygons and GeoNames town positions; none of
that data is in this repository.

### Invented routes

`at` is the middle of the route's bounding box (route metres); `place` is
where that middle lands. All spots are inside 38.3–38.6° N, 8.0–7.5° W, the
larger routes at least 15 km apart, so no two tracks overlap.

| Route | Size (km) | `at` (m east, m north) | `place` (° N, ° E) | Area |
| --- | --- | --- | --- | --- |
| Island Tour (`island-tour`) | 7.6 × 7.0 | 765, −593 | 38.48, −7.82 | south-east of Évora, north of Torre de Coelheiros |
| Cape Loop (`cape-loop`) | 7.6 × 4.0 | 765, −2070 | 38.56, −7.68 | east of Évora, south of São Miguel de Machede |
| Col de la Forge (`col-de-la-forge`) | 4.7 × 3.0 | 163, 1412 | 38.32, −7.82 | south, between Oriola and Viana do Alentejo |
| Balcony Road (`balcony-road`) | 4.7 × 2.3 | 163, 1085 | 38.48, −7.54 | east, between Montoito and Corval |
| Riverside Flats (`riverside-flats`) | 2.5 × 2.5 | −8, −1092 | 38.34, −7.52 | south of Reguengos de Monsaraz |
| Forge Circuit (`forge-circuit`) | 3.6 × 1.6 | 447, 2080 | 38.40, −7.96 | south, north of Aguiar |
| Rolling Hills (`rolling-hills`) | 1.8 × 2.8 | 1849, −311 | 38.40, −7.68 | south-east, east of Monte do Trigo |
| Velodrome (`velodrome`) | 0.1 × 0.05 | 25, 24 | 38.50, −7.93 | south of Évora (8 km or more from the others) |

A route that is not in the table (a route added later, before it gets a
spot) starts at **38.40° N, 7.84° W** and keeps its shape from there. Every
route in `routes/` must have a spot: a test fails otherwise. Give a new
route its own spot, at least 15 km from the others, on land and away from
towns and reservoirs, and add it to `REAL_PLACES`.

The spots were chosen by a search over the area: every point of each
route, placed there, had to stay in the box, off water (OpenStreetMap-derived
water polygons, which in the Alentejo include many small farm reservoirs)
and clear of towns and villages (GeoNames places and approximate village
positions), with the larger reservoirs, among them Alqueva and Monte Novo,
kept at a distance. That data was only used to choose the numbers; none of
it is in the repository. The check was made without a street map: a track
can still cross a farm track or a field boundary, which is expected for a
virtual ride.

## Checking it

`cd client && node --test test/realMap.test.js`:

- the Lanzarote file lies within 10 m of the source GPX at sampled points
  and at route vertices, inside Lanzarote, with the game's elevation;
- each invented route lies inside the Alentejo box and around its spot, no
  two overlap, the spots are 15 km apart (8 km for the velodrome), and
  lengths and distances across the route are kept to 0.1 %;
- FIT, GPX and TCX carry the same moved positions; the FIT stays a virtual
  ride; what goes to Strava is the moved FIT;
- every ride file `main.js` writes names the ride's route;
- the samples, the world origin, Lanzarote's `geo` and the ride image's
  track are unchanged by an export.
