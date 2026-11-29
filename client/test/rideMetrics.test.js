// GOCARMO Ride: the maths of the in-ride metrics panel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RideMetrics, wattsPerKg, zoneBar, zoneSegments, heartZone, lapProgress, segmentProgress, WEIGHTED_WINDOW_S } from "../public/js/ride/rideMetrics.js";
import { weightedPower as summaryWeightedPower } from "../public/js/ride/powerAnalysis.js";
import { RouteGeometry } from "../public/js/route/geometry.js";

const T0 = Date.UTC(2026, 10, 29, 10, 0, 0);
const close = (actual, expected, epsilon = 1e-9) => assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} ≈ ${expected}`);

/** Samples of the given watts, `stepMs` apart. */
const samplesOf = (powers, { stepMs = 1000, startMs = 0, heartRate = null } = {}) => powers.map((power, i) => ({ t: T0 + startMs + i * stepMs, power, heartRate }));
function metricsOf(samples) {
  const metrics = new RideMetrics();
  for (const sample of samples) metrics.add(sample);
  return metrics.snapshot();
}

/** Weighted (normalized) power by its definition: 4th root of the mean of (30 s rolling mean)^4, over 1 Hz watts. */
function referenceWp(series) {
  const rolling = [];
  for (let end = WEIGHTED_WINDOW_S; end <= series.length; end += 1) rolling.push(series.slice(end - WEIGHTED_WINDOW_S, end).reduce((a, b) => a + b, 0) / WEIGHTED_WINDOW_S);
  return (rolling.reduce((a, r) => a + r ** 4, 0) / rolling.length) ** 0.25;
}

test("a steady ride: every average is the steady power", () => {
  const s = metricsOf(samplesOf(Array(100).fill(200)));
  assert.equal(s.seconds, 100);
  assert.equal(s.avgPower, 200);
  assert.equal(s.power3s, 200);
  close(s.weightedPower, 200);
  assert.equal(s.kJ, 20);
  assert.equal(s.maxPower, 200);
});

test("weighted power is the 4th root of the mean 4th power of the 30 s rolling average", () => {
  const series = [...Array(30).fill(100), ...Array(30).fill(300), ...Array(15).fill(0), ...Array(20).fill(450)];
  const s = metricsOf(samplesOf(series));
  close(s.weightedPower, referenceWp(series), 1e-6);
  assert.ok(s.weightedPower > s.avgPower, "surges weigh more than the average");
});

test("weighted power matches the ride summary's weighted power, uneven sample times included", () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const samples = [];
  let t = T0;
  for (let i = 0; i < 400; i += 1) {
    t += 900 + Math.floor(random() * 300);
    samples.push({ t, power: Math.round(120 + random() * 280) });
  }
  const s = metricsOf(samples);
  assert.equal(Math.round(s.weightedPower), summaryWeightedPower(samples, []));
});

test("no weighted power before 30 s of riding in one stretch", () => {
  assert.equal(metricsOf(samplesOf(Array(29).fill(250))).weightedPower, null);
  assert.ok(metricsOf(samplesOf(Array(30).fill(250))).weightedPower !== null);
});

test("a pause starts a new stretch: the 30 s window never spans it", () => {
  const metrics = new RideMetrics();
  for (const sample of samplesOf(Array(20).fill(200))) metrics.add(sample);
  metrics.split();
  for (const sample of samplesOf(Array(20).fill(200), { startMs: 25_000 })) metrics.add(sample);
  const s = metrics.snapshot();
  assert.equal(s.weightedPower, null, "two 20 s stretches are not 30 s of riding");
  assert.equal(s.seconds, 40, "the paused seconds are not counted");
});

test("a gap of more than 5 s also starts a new stretch", () => {
  const s = metricsOf([...samplesOf(Array(20).fill(200)), ...samplesOf(Array(20).fill(200), { startMs: 60_000 })]);
  assert.equal(s.weightedPower, null);
  assert.equal(s.seconds, 40);
});

test("3 s power is the mean of the last three seconds", () => {
  const s = metricsOf(samplesOf([500, 500, 100, 200, 600]));
  assert.equal(s.power3s, 300);
  assert.equal(metricsOf(samplesOf([90])).power3s, 90, "fewer seconds: the mean of those");
});

test("kJ and average power hold the last value between sparse samples", () => {
  // Two seconds apart: each sample also counts for the second after it.
  const s = metricsOf(samplesOf([100, 300, 300], { stepMs: 2000 }));
  assert.deepEqual([s.seconds, s.kJ], [5, 1.1]);
  assert.equal(s.avgPower, 220);
});

test("spikes, gaps in the data and negative values do not break the figures", () => {
  const s = metricsOf(samplesOf([5000, null, Number.NaN, -20, 100]));
  assert.equal(s.maxPower, 2000, "a sensor spike counts as at most 2000 W");
  assert.equal(s.avgPower, 420);
});

test("average heart rate counts only seconds with a reading", () => {
  const s = metricsOf([...samplesOf([200, 200], { heartRate: 120 }), ...samplesOf([200, 200], { startMs: 2000, heartRate: 140 }), ...samplesOf([200], { startMs: 4000 })]);
  assert.equal(s.avgHeartRate, 130);
  assert.equal(metricsOf(samplesOf([200])).avgHeartRate, null);
});

test("elevation gain adds the climbs only", () => {
  const metrics = new RideMetrics();
  [100, 102, 101, 104, 104, 90].forEach((elevation, i) => metrics.add({ t: T0 + i * 1000, power: 200, elevation }));
  assert.equal(metrics.snapshot().climbedM, 5);
});

test("the interval average counts from the last mark", () => {
  const metrics = new RideMetrics();
  samplesOf(Array(10).fill(100)).forEach((sample) => metrics.add(sample));
  metrics.markInterval();
  assert.equal(metrics.snapshot().intervalAvgPower, null, "nothing ridden in it yet");
  samplesOf(Array(10).fill(300), { startMs: 10_000 }).forEach((sample) => metrics.add(sample));
  assert.equal(metrics.snapshot().intervalAvgPower, 300);
  assert.equal(metrics.snapshot().avgPower, 200);
});

test("each sample costs the same, however long the ride", () => {
  const metrics = new RideMetrics();
  const time = (n, from) => {
    const start = process.hrtime.bigint();
    for (let i = 0; i < n; i += 1) metrics.add({ t: T0 + (from + i) * 1000, power: 200 + (i % 50) });
    return Number(process.hrtime.bigint() - start);
  };
  time(20_000, 0); // warm up
  const early = time(20_000, 20_000);
  for (let i = 0; i < 100_000; i += 1) metrics.add({ t: T0 + (40_000 + i) * 1000, power: 200 });
  const late = time(20_000, 140_000);
  assert.ok(late < early * 5, `${late} ns vs ${early} ns`);
});

test("W/kg needs a weight", () => {
  assert.equal(wattsPerKg(300, 75), 4);
  assert.equal(wattsPerKg(300, 0), null);
  assert.equal(wattsPerKg(-5, 75), 0);
});

test("power zones follow FTP, and the bar places the power on 0–150 % of it", () => {
  assert.deepEqual(zoneBar(100, 200), { zone: 1, fraction: 0.5, position: 0.5 / 1.5 });
  assert.equal(zoneBar(150, 200).zone, 2);
  assert.equal(zoneBar(170, 200).zone, 3);
  assert.equal(zoneBar(200, 200).zone, 4);
  assert.equal(zoneBar(230, 200).zone, 5);
  assert.equal(zoneBar(260, 200).zone, 6);
  assert.equal(zoneBar(400, 200).position, 1, "clamped at the end of the bar");
  assert.deepEqual(zoneBar(200, 0), { zone: 0, fraction: null, position: 0 });
});

test("the zone bar's segments cover it end to end", () => {
  const segments = zoneSegments();
  assert.deepEqual(segments.map((s) => s.zone), [1, 2, 3, 4, 5, 6]);
  assert.equal(segments[0].from, 0);
  assert.equal(segments.at(-1).to, 1);
  for (let i = 1; i < segments.length; i += 1) assert.equal(segments[i].from, segments[i - 1].to);
  close(segments[3].to, 1.06 / 1.5);
});

test("heart-rate zones need the maximum heart rate", () => {
  assert.deepEqual([110, 120, 140, 160, 185].map((hr) => heartZone(hr, 200)), [1, 2, 3, 4, 5]);
  assert.equal(heartZone(150, null), 0);
  assert.equal(heartZone(null, 190), 0);
});

/** A 1000 m loop with a climb from 250 m to 500 m. */
function loop() {
  return new RouteGeometry({
    id: "loop",
    name: "Loop",
    lanes: 4,
    seed: 1,
    points: [
      [0, 0, 100],
      [250, 0, 100],
      [250, 250, 110],
      [0, 250, 110],
    ],
    markers: [
      { type: "start_finish", distance: 0 },
      { type: "climb", distance: 250, length: 250, name: "Wall" },
    ],
  });
}

test("lap progress goes round the loop", () => {
  const route = loop();
  close(lapProgress(route, 250), 0.25, 1e-6);
  close(lapProgress(route, route.length + 100), 100 / route.length, 1e-6);
  assert.equal(lapProgress({ loop: false, length: 1000 }, 10), null);
});

test("segment progress inside a climb, none outside", () => {
  const route = loop();
  const inside = segmentProgress(route, 300);
  assert.equal(inside.type, "climb");
  assert.equal(inside.name, "Wall");
  close(inside.fraction, 50 / 250, 1e-6);
  close(inside.leftM, 200, 1e-6);
  assert.equal(segmentProgress(route, 100), null);
});
