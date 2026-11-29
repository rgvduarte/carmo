// GOCARMO Ride: riders move evenly between 2 Hz states that arrive with
// network jitter, and the route map on the ride screen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RiderSmoother, ServerClock } from "../public/js/ride/smoothing.js";
import { ROUTE_MAP_POINTS, routeMapDue, thinnedNodes } from "../public/js/view/minimapView.js";
import { squareRoute } from "./helpers.js";

const TICK_HZ = 20;

/** Per-frame speeds of rider 1 at 60 fps, fed with states every `every` ticks, each `delays[i]` seconds late. */
function shownSpeeds({ every, delays, speed = 10, useTick = true, seconds = 6 }) {
  const smoother = new RiderSmoother(squareRoute());
  const states = [];
  for (let i = 0; (i * every) / TICK_HZ < seconds; i++) {
    const tick = i * every;
    states.push({ tick, at: tick / TICK_HZ + delays[i % delays.length], distance: (speed * tick) / TICK_HZ });
  }
  const speeds = [];
  let next = 0;
  let last = null;
  for (let frame = 0; frame < seconds * 60; frame++) {
    const now = frame / 60;
    while (next < states.length && states[next].at <= now) {
      const s = states[next++];
      smoother.update([{ id: 1, distance: s.distance, lane: 0, speed }], s.at, useTick ? s.tick : undefined);
    }
    const [rider] = smoother.sample(now);
    if (rider && last !== null && now > 2) speeds.push(squareRoute().signedGap(last, rider.distance) * 60);
    if (rider) last = rider.distance;
  }
  return speeds;
}

const spread = (speeds) => Math.max(...speeds) - Math.min(...speeds);
// Arrival delays as on Wi-Fi: mostly 20 to 40 ms, one in six 140 ms.
const WIFI = [0.02, 0.035, 0.025, 0.14, 0.03, 0.04];

test("states placed by the server's tick move a rider evenly through network jitter at 2 Hz", () => {
  const speeds = shownSpeeds({ every: 10, delays: WIFI });
  assert.ok(spread(speeds) < 0.5, `speed on screen varied by ${spread(speeds).toFixed(2)} m/s`);
});

test("states placed by their arrival made the same rider surge and brake (the old behaviour)", () => {
  const speeds = shownSpeeds({ every: 10, delays: WIFI, useTick: false });
  assert.ok(spread(speeds) > 3, `speed on screen varied by only ${spread(speeds).toFixed(2)} m/s`);
});

test("a state lost at 2 Hz does not stop the rider", () => {
  const smoother = new RiderSmoother(squareRoute());
  for (let i = 0; i <= 6; i++) smoother.update([{ id: 1, distance: i * 5, lane: 0, speed: 10 }], i * 0.5, i * 10);
  const at = smoother.sample(3.4)[0].distance;
  // The state of tick 70 (3.5 s) never came; 0.4 s after the last one the rider still moves.
  const later = smoother.sample(3.9)[0].distance;
  assert.ok(later - at > 4, `moved ${(later - at).toFixed(2)} m in 0.5 s`);
});

test("the speed shown changes smoothly between states instead of in steps", () => {
  const smoother = new RiderSmoother(squareRoute());
  smoother.update([{ id: 1, distance: 0, lane: 0, speed: 8 }], 0, 0);
  smoother.update([{ id: 1, distance: 4.25, lane: 0, speed: 9 }], 0.5, 10);
  const halfway = smoother.sample(0.75)[0].speed;
  assert.ok(halfway > 9.3 && halfway < 9.7, `speed ${halfway}`);
  smoother.update([{ id: 1, distance: 9, lane: 0, speed: 0 }], 1, 20);
  assert.ok(smoother.sample(1.2)[0].speed >= 0, "never below 0");
});

test("the server clock follows the earliest states without jumps", () => {
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  const clock = new ServerClock();
  clock.observe(0, 10.1);
  assert.ok(near(clock.serverTime(10.1), 0), "the first state sets the clock");
  clock.observe(10, 10.55);
  // That state came 0.05 s earlier than the first one: the clock moves towards it at 3 % only.
  assert.ok(near(clock.serverTime(10.55), 0.45 + 0.03 * 0.45), `server time ${clock.serverTime(10.55)}`);
  clock.observe(20, 11.25);
  // A late state does not hold the clock back.
  assert.ok(clock.serverTime(11.25) > 1.15, `server time ${clock.serverTime(11.25)}`);
  // Settled: the earliest arrival, given up at 1 % a second.
  assert.ok(near(clock.serverTime(14.55), 14.55 - (10.05 + 0.01 * 4)), `server time ${clock.serverTime(14.55)}`);
  clock.observe(5, 15);
  assert.ok(near(clock.serverTime(15), 0.25), "a counter that starts again resets the clock");
});

test("the tick rate from welcome turns ticks into seconds", () => {
  const clock = new ServerClock();
  clock.setTickHz(10);
  assert.equal(clock.tickTime(15), 1.5);
  clock.setTickHz(undefined);
  assert.equal(clock.tickTime(20), 1);
});

test("the route map draws a long lap from a few hundred points, its end kept", () => {
  const nodes = Array.from({ length: 2001 }, (_, i) => ({ x: i, y: 0 }));
  const kept = thinnedNodes(nodes);
  assert.ok(kept.length <= ROUTE_MAP_POINTS + 1);
  assert.equal(kept[0], nodes[0]);
  assert.equal(kept.at(-1), nodes.at(-1));
  const short = nodes.slice(0, 10);
  assert.equal(thinnedNodes(short), short);
});

test("the route map is drawn a few times a second, not every frame", () => {
  assert.equal(routeMapDue(null, 5), true);
  assert.equal(routeMapDue(5, 5 + 1 / 60), false);
  assert.equal(routeMapDue(5, 5.2), true);
  assert.equal(routeMapDue(5, 1), true, "a clock that went back draws at once");
});
