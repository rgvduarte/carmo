/**
 * GOCARMO Ride: the live figures of the in-ride metrics panel.
 *
 * `RideMetrics` takes the ride's samples as they come (about one a second)
 * and keeps running totals, so each sample costs the same however long the
 * ride is: nothing here walks the whole recording, unlike `powerAnalysis.js`,
 * whose figures it matches. Samples are resampled to whole seconds the way
 * `powerSeries` does, holding the last value; a gap of more than 5 s, or a
 * call to `split()` (a pause), starts a new stretch, so the 30 s window of
 * weighted power (4th root of the mean 4th power of the 30 s rolling mean,
 * as `weightedPower` in powerAnalysis.js) never reaches across a pause.
 *
 * Pure: no DOM, no clock (times come with the samples).
 */
import { POWER_CAP_W } from "./powerAnalysis.js";
import { zoneFor } from "./workout.js";

/** Rolling window of weighted power, in seconds. */
export const WEIGHTED_WINDOW_S = 30;
/** Window of the smoothed "3 s" power. */
export const SHORT_WINDOW_S = 3;
const MAX_GAP_MS = 5000;

const watts = (value) => Math.min(POWER_CAP_W, Number.isFinite(value) && value > 0 ? value : 0);

export class RideMetrics {
  #seconds = 0;
  #joules = 0;
  #maxPower = 0;
  #weighted = { sum4: 0, count: 0 };
  /** The last WEIGHTED_WINDOW_S seconds of this stretch, as a ring with its sum. */
  #window = { values: new Float64Array(WEIGHTED_WINDOW_S), sum: 0, filled: 0, next: 0 };
  /** The last SHORT_WINDOW_S seconds, across stretches. */
  #short = [];
  #heart = { sum: 0, count: 0 };
  #climbedM = 0;
  #lastElevation = null;
  /** The sample before the newest one, held between whole seconds. */
  #held = null;
  #nextSecondT = null;
  #split = true;
  #mark = { seconds: 0, joules: 0 };

  /**
   * Adds a ride sample. Only riding time belongs here: leave paused time out
   * and call `split()` when a pause starts.
   * @param {{t: number, power?: ?number, heartRate?: ?number, elevation?: ?number}} sample t in ms
   */
  add({ t, power = 0, heartRate = null, elevation = null }) {
    const sample = { t, power: watts(power), heartRate: Number.isFinite(heartRate) && heartRate > 0 ? heartRate : null };
    if (this.#split || this.#held === null || t - this.#held.t > MAX_GAP_MS || t < this.#held.t) {
      this.#startStretch(t);
    } else {
      // Every whole second before this sample holds the previous one's values.
      while (this.#nextSecondT < t) this.#pushSecond(this.#held);
    }
    if (this.#nextSecondT === t) this.#pushSecond(sample);
    this.#held = sample;
    if (Number.isFinite(elevation)) {
      if (this.#lastElevation !== null && elevation > this.#lastElevation) this.#climbedM += elevation - this.#lastElevation;
      this.#lastElevation = elevation;
    }
  }

  /** The next sample starts a new stretch (call it when the ride is paused). */
  split() {
    this.#split = true;
  }

  /** Starts a new interval: `intervalAvgPower` counts from here (a workout block). */
  markInterval() {
    this.#mark = { seconds: this.#seconds, joules: this.#joules };
  }

  #startStretch(t) {
    this.#split = false;
    this.#nextSecondT = t;
    const w = this.#window;
    w.values.fill(0);
    w.sum = 0;
    w.filled = 0;
    w.next = 0;
  }

  #pushSecond({ power, heartRate }) {
    this.#nextSecondT += 1000;
    this.#seconds += 1;
    this.#joules += power;
    if (power > this.#maxPower) this.#maxPower = power;
    if (heartRate !== null) {
      this.#heart.sum += heartRate;
      this.#heart.count += 1;
    }
    this.#short.push(power);
    if (this.#short.length > SHORT_WINDOW_S) this.#short.shift();
    const w = this.#window;
    w.sum += power - w.values[w.next];
    w.values[w.next] = power;
    w.next = (w.next + 1) % WEIGHTED_WINDOW_S;
    w.filled = Math.min(WEIGHTED_WINDOW_S, w.filled + 1);
    if (w.filled === WEIGHTED_WINDOW_S) {
      this.#weighted.sum4 += (w.sum / WEIGHTED_WINDOW_S) ** 4;
      this.#weighted.count += 1;
    }
  }

  /**
   * The figures so far. Powers in watts (not rounded); null where there is
   * not enough riding yet (weighted power needs 30 s in one stretch).
   */
  snapshot() {
    const seconds = this.#seconds;
    const intervalS = seconds - this.#mark.seconds;
    return {
      seconds,
      avgPower: seconds ? this.#joules / seconds : null,
      power3s: this.#short.length ? this.#short.reduce((a, b) => a + b, 0) / this.#short.length : null,
      weightedPower: this.#weighted.count ? (this.#weighted.sum4 / this.#weighted.count) ** 0.25 : null,
      maxPower: this.#maxPower,
      kJ: this.#joules / 1000,
      avgHeartRate: this.#heart.count ? this.#heart.sum / this.#heart.count : null,
      climbedM: this.#climbedM,
      intervalAvgPower: intervalS > 0 ? (this.#joules - this.#mark.joules) / intervalS : null,
    };
  }
}

/** Watts per kilogram, or null without a weight. */
export function wattsPerKg(power, weightKg) {
  if (!(weightKg > 0) || !Number.isFinite(power)) return null;
  return Math.max(0, power) / weightKg;
}

/** Upper ends of power zones 1–5 as fractions of FTP (zone 6 is above); the same as `zoneFor`. */
export const POWER_ZONE_EDGES = Object.freeze([0.56, 0.76, 0.91, 1.06, 1.21]);
/** The zone bar spans 0 to 150 % of FTP. */
export const ZONE_BAR_TOP = 1.5;

/**
 * Where a power sits on the zone bar: its zone (1–6, 0 without FTP), its
 * share of FTP and its position along the bar (0 … 1, clamped).
 */
export function zoneBar(power, ftp) {
  if (!(ftp > 0) || !Number.isFinite(power)) return { zone: 0, fraction: null, position: 0 };
  const fraction = Math.max(0, power) / ftp;
  return { zone: zoneFor(fraction), fraction, position: Math.min(1, fraction / ZONE_BAR_TOP) };
}

/** The zone bar's segments as `{zone, from, to}` positions (0 … 1) along it. */
export function zoneSegments() {
  const edges = [0, ...POWER_ZONE_EDGES, ZONE_BAR_TOP];
  return edges.slice(0, -1).map((from, i) => ({ zone: i + 1, from: from / ZONE_BAR_TOP, to: edges[i + 1] / ZONE_BAR_TOP }));
}

/**
 * Heart-rate zone 1–5 by share of the maximum heart rate (under 60 %, 70,
 * 80, 90, above); 0 when the maximum is not known, and the panel then shows
 * no zone.
 */
export function heartZone(heartRate, maxHeartRate) {
  if (!(maxHeartRate > 0) || !(heartRate > 0)) return 0;
  const share = heartRate / maxHeartRate;
  if (share < 0.6) return 1;
  if (share < 0.7) return 2;
  if (share < 0.8) return 3;
  if (share < 0.9) return 4;
  return 5;
}

/** How far round the lap: 0 … 1 on a loop, null on a route that is not one. */
export function lapProgress(route, distance) {
  if (!route?.loop || !(route.length > 0) || !Number.isFinite(distance)) return null;
  return route.wrap(distance) / route.length;
}

/**
 * The climb or sprint I am in: its type, name, how much of it is done (0 … 1)
 * and the metres left; null outside one.
 */
export function segmentProgress(route, distance) {
  if (!route?.markers || !Number.isFinite(distance)) return null;
  for (const marker of route.markers) {
    if ((marker.type !== "climb" && marker.type !== "sprint") || !(marker.length > 0)) continue;
    const since = route.wrap(distance - marker.distance);
    if (since < marker.length) {
      return { type: marker.type, name: typeof marker.name === "string" ? marker.name : "", fraction: since / marker.length, leftM: marker.length - since };
    }
  }
  return null;
}
