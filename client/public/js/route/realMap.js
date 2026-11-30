/**
 * GOCARMO Ride: where a ride lands on a real map once it leaves the game
 * (.fit, .tcx, .gpx and Strava). See docs/gocarmo-maps.md.
 *
 * The game itself is unchanged: positions are recorded exactly as upstream
 * records them (route/geo.js, around the world origin in the sea south of
 * Mallorca, or a route's own `geo`), and the ride image, the autosave and
 * everything else that reads them back keep working with those. Only the
 * files that leave the game are moved, here, when they are written:
 *
 * - Lanzarote Lava 180 was made from real roads (routes/sources/): its files
 *   go back to them. The route's metres are the source GPX projected around
 *   its first trackpoint (route/gpxImport.js `projectTrack`); `toLatLon`
 *   around that same point is the exact inverse.
 * - Every invented route lands in open countryside of the Alentejo, south
 *   and east of Évora, each at its own spot, at least 15 km from the next
 *   (the velodrome, 100 m across, a little closer). The route keeps its
 *   shape and size: its metres are laid out around the spot with the same
 *   local projection.
 *
 * Rides stay virtual rides (FIT sub-sport, GPX `<type>`), so they never
 * count on real segments.
 */
import { WORLD_ORIGIN, fromLatLon, toLatLon } from "./geo.js";

/** The part of the Alentejo the invented routes land in (degrees). */
export const ALENTEJO = Object.freeze({ south: 38.3, north: 38.6, west: -8.0, east: -7.5 });

const spot = (lat, lon) => Object.freeze({ lat, lon });

/**
 * Per route: `frame`, the origin its positions are recorded with (its `geo`,
 * or the world origin); `at`, a point of the route in its own metres (east,
 * north); `place`, where that point lands on the real map. For an invented
 * route `at` is the middle of the route's bounding box.
 */
export const REAL_PLACES = Object.freeze({
  // Lanzarote: the first trackpoint of routes/sources/lanzarote-lava-180.gpx, the route's (0, 0).
  "lanzarote-lava-180": Object.freeze({ frame: spot(38, 2.6), at: Object.freeze([0, 0]), place: spot(28.920799, -13.662874), real: true }),
  "island-tour": Object.freeze({ frame: WORLD_ORIGIN, at: Object.freeze([765, -593]), place: spot(38.48, -7.82) }),
  "cape-loop": Object.freeze({ frame: WORLD_ORIGIN, at: Object.freeze([765, -2070]), place: spot(38.56, -7.68) }),
  "col-de-la-forge": Object.freeze({ frame: WORLD_ORIGIN, at: Object.freeze([163, 1412]), place: spot(38.32, -7.82) }),
  "balcony-road": Object.freeze({ frame: WORLD_ORIGIN, at: Object.freeze([163, 1085]), place: spot(38.48, -7.54) }),
  "riverside-flats": Object.freeze({ frame: WORLD_ORIGIN, at: Object.freeze([-8, -1092]), place: spot(38.34, -7.52) }),
  "forge-circuit": Object.freeze({ frame: WORLD_ORIGIN, at: Object.freeze([447, 2080]), place: spot(38.4, -7.96) }),
  "rolling-hills": Object.freeze({ frame: WORLD_ORIGIN, at: Object.freeze([1849, -311]), place: spot(38.4, -7.68) }),
  velodrome: Object.freeze({ frame: WORLD_ORIGIN, at: Object.freeze([25, 24]), place: spot(38.5, -7.93) }),
});

/**
 * Where a ride on a route this table does not know starts: its first
 * position lands here and the rest keeps its shape around it.
 */
export const FALLBACK_PLACE = spot(38.4, -7.84);

/**
 * The real-map placement of a route, or null for one the table does not know.
 * @param {?string} routeId
 */
export function realPlace(routeId) {
  return typeof routeId === "string" && Object.hasOwn(REAL_PLACES, routeId) ? REAL_PLACES[routeId] : null;
}

/**
 * A recorded position on the real map.
 * @param {number} lat as recorded (degrees)
 * @param {number} lon as recorded (degrees)
 * @param {{frame: {lat: number, lon: number}, at: number[], place: {lat: number, lon: number}}} placement
 * @returns {{lat: number, lon: number}}
 */
export function realLatLon(lat, lon, { frame, at, place }) {
  const { x, y } = fromLatLon(lat, lon, frame);
  return toLatLon(x - at[0], y - at[1], place);
}

/**
 * Copies of the samples with their positions on the real map; samples
 * without a position stay without. The samples themselves are not changed.
 * @param {{lat: ?number, lon: ?number}[]} samples as recorded
 * @param {?string} routeId the route the ride was on (the one it started on)
 */
export function realSamples(samples, routeId) {
  let placement = realPlace(routeId);
  if (!placement) {
    const first = samples.find((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon));
    if (!first) return samples.map((s) => ({ ...s }));
    placement = { frame: { lat: first.lat, lon: first.lon }, at: [0, 0], place: FALLBACK_PLACE };
  }
  return samples.map((s) => (Number.isFinite(s.lat) && Number.isFinite(s.lon) ? { ...s, ...realLatLon(s.lat, s.lon, placement) } : { ...s }));
}
