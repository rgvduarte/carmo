// GOCARMO Ride: where ride files land on a real map (js/route/realMap.js, docs/gocarmo-maps.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { RouteGeometry } from "../public/js/route/geometry.js";
import { WORLD_ORIGIN, toLatLon } from "../public/js/route/geo.js";
import { parseGpx } from "../public/js/route/gpxImport.js";
import { ALENTEJO, FALLBACK_PLACE, REAL_PLACES, realLatLon, realPlace, realSamples } from "../public/js/route/realMap.js";
import { RideRecorder } from "../public/js/ride/rideRecorder.js";
import { rideTrack } from "../public/js/view/rideCardModel.js";
import { StravaClient } from "../public/js/net/strava.js";
import { fitMessages } from "./helpers.js";

const ROUTES = new URL("../../routes/", import.meta.url);
const routeFile = (id) => JSON.parse(readFileSync(new URL(`${id}.json`, ROUTES), "utf8"));
const ROUTE_IDS = readdirSync(ROUTES)
  .filter((name) => name.endsWith(".json"))
  .map((name) => name.slice(0, -5));
const INVENTED = ROUTE_IDS.filter((id) => !REAL_PLACES[id]?.real);
const LANZAROTE = "lanzarote-lava-180";

const RAD = Math.PI / 180;
const R = 6371008.8;
/** Metres between two points (haversine, the distance Strava measures). */
function metres(a, b) {
  const h = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/** Metres from `p` to the polyline `line` (local flat projection around `p`). */
function toLine(p, line) {
  const k = Math.cos(p.lat * RAD);
  const xy = (q) => [(q.lon - p.lon) * RAD * R * k, (q.lat - p.lat) * RAD * R];
  let best = Infinity;
  let prev = xy(line[0]);
  for (let i = 1; i < line.length; i += 1) {
    const next = xy(line[i]);
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, -(prev[0] * dx + prev[1] * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(prev[0] + t * dx, prev[1] + t * dy));
    prev = next;
  }
  return best;
}

const T0 = Date.UTC(2026, 10, 30, 9, 0, 0);
/** A ride as main.js records it: positions from the route's own `geo`, one sample a second. */
function rideOn(route, distances) {
  const recorder = new RideRecorder();
  distances.forEach((d, i) => {
    const position = route.positionAt(d);
    recorder.add({ t: T0 + i * 1000, distance: d, power: 200, cadence: 90, heartRate: 140, speed: 9, elevation: route.elevationAt(d), ...toLatLon(position.x, position.y, route.geo), route: route.id, routeM: d });
  });
  return recorder;
}
const gpxPoints = (gpx) => [...gpx.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"><ele>([^<]+)<\/ele>/g)].map((m) => ({ lat: Number(m[1]), lon: Number(m[2]), ele: Number(m[3]) }));
const tcxPoints = (tcx) => [...tcx.matchAll(/<LatitudeDegrees>([^<]+)<\/LatitudeDegrees><LongitudeDegrees>([^<]+)<\/LongitudeDegrees>/g)].map((m) => ({ lat: Number(m[1]), lon: Number(m[2]) }));
// FIT positions are sint32 semicircles; the helper reads every field unsigned.
const signed = (v) => (v >= 2 ** 31 ? v - 2 ** 32 : v);
const fitPoints = (bytes) =>
  fitMessages(bytes)
    .filter((m) => m.global === 20)
    .map((m) => ({ lat: signed(m.values[0]) * (180 / 2 ** 31), lon: signed(m.values[1]) * (180 / 2 ** 31) }));

/** Positions along the route, every ~50 m, in the game's metres. */
function inGame(id) {
  const route = new RouteGeometry(routeFile(id));
  const step = Math.max(5, Math.min(50, route.length / 200));
  const positions = [];
  for (let d = 0; d < route.length; d += step) positions.push(route.positionAt(d));
  return { route, positions };
}
/** The same positions on the real map. */
function exportedRoute(id) {
  const { route, positions } = inGame(id);
  return realSamples(positions.map((p) => toLatLon(p.x, p.y, route.geo)), id);
}

// ------------------------------------------------------------- Lanzarote ---

test("Lanzarote Lava 180 is placed on its source: the GPX's first trackpoint, recorded around the route's own geo", () => {
  const source = parseGpx(readFileSync(new URL("sources/lanzarote-lava-180.gpx", ROUTES), "utf8"));
  const place = realPlace(LANZAROTE);
  assert.equal(place.real, true);
  assert.deepEqual(place.place, { lat: source[0].lat, lon: source[0].lon });
  assert.deepEqual(place.frame, routeFile(LANZAROTE).geo, "the frame is what the game records the route with");
  assert.deepEqual(place.at, [0, 0]);
});

test("a Lanzarote ride file lies on the real roads of the source GPX (within 10 m) and keeps the game's elevation", () => {
  const source = parseGpx(readFileSync(new URL("sources/lanzarote-lava-180.gpx", ROUTES), "utf8"));
  const route = new RouteGeometry(routeFile(LANZAROTE));
  const distances = [];
  for (let d = 0; d < route.length; d += 997) distances.push(d);
  const recorder = rideOn(route, distances);
  const points = gpxPoints(recorder.toGpx({ name: "Lanzarote", routeId: LANZAROTE }));
  assert.equal(points.length, distances.length);
  let worst = 0;
  points.forEach((p, i) => {
    worst = Math.max(worst, toLine(p, source));
    assert.ok(Math.abs(p.ele - route.elevationAt(distances[i])) < 0.051, "elevation is the game's");
  });
  assert.ok(worst < 10, `worst ${worst.toFixed(2)} m from the source roads`);
  // Every vertex of the route, not only samples.
  for (const [x, y] of routeFile(LANZAROTE).points.filter((_, i) => i % 7 === 0)) {
    const internal = toLatLon(x, y, route.geo);
    assert.ok(toLine(realLatLon(internal.lat, internal.lon, realPlace(LANZAROTE)), source) < 10);
  }
  // Inside Lanzarote, far from the sea where the game keeps it.
  for (const p of points) assert.ok(p.lat > 28.8 && p.lat < 29.25 && p.lon > -13.95 && p.lon < -13.4, JSON.stringify(p));
});

// ----------------------------------------------------- invented routes ---

test("every route has a place on the real map, and invented ones are recorded around the world origin", () => {
  for (const id of ROUTE_IDS) assert.ok(realPlace(id), `${id} has a place in REAL_PLACES`);
  for (const id of INVENTED) {
    assert.equal(routeFile(id).geo, undefined, `${id} has no geo of its own`);
    assert.deepEqual(realPlace(id).frame, WORLD_ORIGIN);
  }
  assert.ok(INVENTED.length >= 8);
});

test("each invented route lands inside the Alentejo box, around its own spot", () => {
  for (const id of INVENTED) {
    const points = exportedRoute(id);
    for (const p of points) {
      assert.ok(p.lat > ALENTEJO.south && p.lat < ALENTEJO.north && p.lon > ALENTEJO.west && p.lon < ALENTEJO.east, `${id}: ${JSON.stringify(p)}`);
      assert.ok(metres(p, realPlace(id).place) < 8000, `${id} stays around its spot`);
    }
  }
});

test("no two routes overlap: their boxes on the map are apart, the larger ones 15 km between spots", () => {
  const boxes = INVENTED.map((id) => {
    const points = exportedRoute(id);
    const lats = points.map((p) => p.lat);
    const lons = points.map((p) => p.lon);
    return { id, south: Math.min(...lats), north: Math.max(...lats), west: Math.min(...lons), east: Math.max(...lons) };
  });
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const [a, b] = [boxes[i], boxes[j]];
      const apart = a.north < b.south || b.north < a.south || a.east < b.west || b.east < a.west;
      assert.ok(apart, `${a.id} and ${b.id} overlap`);
      const gap = metres(realPlace(a.id).place, realPlace(b.id).place);
      assert.ok(gap >= (a.id === "velodrome" || b.id === "velodrome" ? 8000 : 15000), `${a.id}–${b.id}: ${Math.round(gap)} m`);
    }
  }
});

test("an invented route keeps its shape and size on the real map", () => {
  for (const id of INVENTED) {
    const { positions } = inGame(id);
    const points = exportedRoute(id);
    let length = 0;
    let expected = 0;
    for (let i = 1; i < points.length; i += 1) {
      length += metres(points[i - 1], points[i]);
      expected += Math.hypot(positions[i].x - positions[i - 1].x, positions[i].y - positions[i - 1].y);
    }
    assert.ok(Math.abs(length - expected) / expected < 0.001, `${id}: ${length.toFixed(0)} m vs ${expected.toFixed(0)} m`);
    // Distances between far-apart points too (shape, not only length).
    for (const [i, j] of [[0, Math.floor(points.length / 2)], [Math.floor(points.length / 4), Math.floor((3 * points.length) / 4)]]) {
      const across = metres(points[i], points[j]);
      const want = Math.hypot(positions[j].x - positions[i].x, positions[j].y - positions[i].y);
      assert.ok(Math.abs(across - want) < Math.max(1, want * 0.001), `${id}: ${across} vs ${want}`);
    }
  }
});

test("a ride on a route the table does not know starts at the fallback spot and keeps its shape", () => {
  const samples = [toLatLon(0, 0), toLatLon(1000, 0), { lat: null, lon: null }, toLatLon(1000, 1000)];
  const out = realSamples(samples, "someone-elses-route");
  assert.ok(metres(out[0], FALLBACK_PLACE) < 0.01);
  assert.ok(Math.abs(metres(out[0], out[1]) - 1000) < 0.5);
  assert.deepEqual(out[2], { lat: null, lon: null });
  assert.ok(Math.abs(metres(out[1], out[3]) - 1000) < 0.5);
  assert.deepEqual(realSamples([{ lat: null, lon: null }], null), [{ lat: null, lon: null }], "a studio class has no positions to move");
});

// ---------------------------------------------------------- the files ---

test("FIT, GPX and TCX all carry the real-map positions, and stay virtual rides", () => {
  const route = new RouteGeometry(routeFile("rolling-hills"));
  const recorder = rideOn(route, Array.from({ length: 30 }, (_, i) => i * 9));
  const expected = realSamples(recorder.samples, "rolling-hills");
  const close = (a, b) => Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lon - b.lon) < 1e-6;
  const gpx = recorder.toGpx({ name: "Rolling Hills", routeId: "rolling-hills" });
  const tcx = recorder.toTcx({ name: "Rolling Hills", routeId: "rolling-hills" });
  const fitBytes = recorder.toFit({ routeId: "rolling-hills" });
  for (const [kind, points] of [["gpx", gpxPoints(gpx)], ["tcx", tcxPoints(tcx)], ["fit", fitPoints(fitBytes)]]) {
    assert.equal(points.length, expected.length, kind);
    points.forEach((p, i) => assert.ok(close(p, expected[i]), `${kind} ${i}: ${JSON.stringify(p)} vs ${JSON.stringify(expected[i])}`));
    for (const p of points) assert.ok(p.lat > ALENTEJO.south && p.lat < ALENTEJO.north && p.lon > ALENTEJO.west && p.lon < ALENTEJO.east, kind);
  }
  assert.match(gpx, /<type>VirtualRide<\/type>/);
  const session = fitMessages(fitBytes).find((m) => m.global === 18);
  assert.equal(session.values[6], 58, "FIT sub-sport: virtual activity");
});

test("what Strava receives is the FIT file on the real map", async () => {
  const calls = [];
  const strava = new StravaClient({ fetch: async (url, options) => (calls.push({ url, options }), { ok: true, json: async () => ({ id: 1 }) }), timeoutSignal: () => undefined });
  const route = new RouteGeometry(routeFile(LANZAROTE));
  const recorder = rideOn(route, [0, 10, 20, 30]);
  await strava.upload(recorder.toFit({ routeId: LANZAROTE }), "Lanzarote", { route: LANZAROTE });
  const [first] = fitPoints(calls[0].options.body);
  assert.ok(metres(first, realPlace(LANZAROTE).place) < 1, JSON.stringify(first));
});

test("main.js writes every ride file with the ride's route", () => {
  const main = readFileSync(new URL("../public/js/main.js", import.meta.url), "utf8");
  const calls = [...main.matchAll(/\.(toFit|toGpx|toTcx)\(\{[^}]*\}\)/g)].map((m) => m[0]);
  assert.ok(calls.length >= 5, calls.join("\n"));
  for (const call of calls) assert.match(call, /routeId/, call);
});

// --------------------------------------------- the game is unchanged ---

test("the game's own positions and records are unchanged: only the files move", () => {
  assert.deepEqual(WORLD_ORIGIN, { lat: 39, lon: 2.6 }, "upstream's world origin stays");
  assert.deepEqual(routeFile(LANZAROTE).geo, { lat: 38, lon: 2.6 });
  const route = new RouteGeometry(routeFile("col-de-la-forge"));
  const recorder = rideOn(route, Array.from({ length: 40 }, (_, i) => i * 8));
  const before = JSON.stringify(recorder.samples);
  recorder.toFit({ routeId: "col-de-la-forge" });
  recorder.toGpx({ routeId: "col-de-la-forge" });
  recorder.toTcx({ routeId: "col-de-la-forge" });
  assert.equal(JSON.stringify(recorder.samples), before, "exports do not touch the samples (autosave, ride image, splits, ghost lap)");
  // The samples are still in the virtual world near the origin, with the route and metres along it.
  assert.ok(metres(recorder.samples[0], WORLD_ORIGIN) < 5000);
  assert.equal(recorder.samples[5].route, "col-de-la-forge");
  assert.equal(recorder.samples[5].routeM, 40);
  // The ride image draws the track back onto the route from those samples.
  const [piece] = rideTrack(recorder.samples, route.geo);
  const p = route.positionAt(40);
  assert.ok(Math.hypot(piece[5].x - p.x, piece[5].y - p.y) < 0.01);
  // Without a route the files are written as recorded (tools and upstream's own tests).
  assert.match(recorder.toGpx(), new RegExp(`lat="${recorder.samples[0].lat.toFixed(7)}"`));
});
