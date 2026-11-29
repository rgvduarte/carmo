/**
 * Smooth rider motion between server snapshots (2 to 4 Hz) for 60 fps rendering.
 *
 * Each rider is dead-reckoned from its last snapshot using its speed, and the
 * error against new snapshots is blended out over a short time instead of
 * snapping. Distances wrap around the loop.
 *
 * GOCARMO Ride: a snapshot is placed in time by the server's `tick`, not by
 * when it arrived. Arrival times wander by the network's jitter and by a busy
 * server (a 0.1-CPU host sends a state late when its CPU share ran out), and
 * dead reckoning from the arrival time turned every late or early snapshot
 * into a jump back or forward of speed × delay that the camera, fixed to my
 * rider, showed as a judder of the whole picture. See ServerClock.
 */
/** Distances of riders off every route (#15) just grow: no loop to wrap around. */
const OPEN_ROAD = Object.freeze({ wrap: (d) => d, signedGap: (a, b) => b - a });

/** How fast the clock gives up an early arrival as its reference, in seconds per second. */
const CLOCK_RISE_PER_S = 0.01;
/** How fast the clock shown to the riders follows its reference: riders move at most 3 % faster or slower meanwhile. */
const CLOCK_SLEW_PER_S = 0.03;
/** A reference this far from the clock is taken at once (the first states of a ride, a stalled server, a resumed link). */
const CLOCK_RESET_S = 1;
/** Bound on the change of speed carried forward, m/s² (a hard sprint is about 1.5, braking hard about 3). */
const MAX_ACCEL = 4;

/** The server's tick rate when its `welcome` does not say (upstream's default, OPENRADLR_TICK_HZ). */
export const DEFAULT_TICK_HZ = 20;

/**
 * Maps the server's tick counter (`state.tick`, `tick_hz` per second) to local
 * time. The offset follows the earliest arrivals: they carry the least delay,
 * so a snapshot that arrives late is extrapolated further instead of being
 * taken for "now". The reference creeps later on its own, so a lasting change
 * of the delay (or a server whose ticks fall behind the clock) is followed
 * within seconds.
 */
export class ServerClock {
  /** Local time minus server time of the earliest arrival, rising slowly; null before the first state. */
  #reference = null;
  #referenceAt = null;
  /** The offset in use: it follows the reference without jumps. */
  #offset = null;
  #offsetAt = null;
  #lastTick = null;
  tickS = 1 / DEFAULT_TICK_HZ;
  /** Typical time between snapshots in seconds, once known. */
  intervalS = null;

  /** Sets the server's tick rate (from `welcome.tick_hz`); a changed rate starts the clock afresh. */
  setTickHz(hz) {
    const tickS = Number.isFinite(hz) && hz > 0 ? 1 / hz : 1 / DEFAULT_TICK_HZ;
    if (tickS !== this.tickS) {
      this.reset();
      this.tickS = tickS;
    }
  }

  /** @param {number} tick the snapshot's tick @param {number} nowS local arrival time in seconds */
  observe(tick, nowS) {
    if (!Number.isFinite(tick)) return;
    // A new world (or a restarted server) counts from 0 again.
    if (this.#lastTick !== null && tick < this.#lastTick) this.reset();
    if (this.#lastTick !== null && tick > this.#lastTick) {
      const step = (tick - this.#lastTick) * this.tickS;
      this.intervalS = this.intervalS === null ? step : this.intervalS + (step - this.intervalS) * 0.1;
    }
    this.#lastTick = tick;
    const offset = nowS - tick * this.tickS;
    const reference = this.#reference === null ? null : this.#referenceNow(nowS);
    this.#reference = reference === null ? offset : Math.min(offset, reference);
    this.#referenceAt = nowS;
    this.#follow(nowS);
  }

  #referenceNow(nowS) {
    return this.#reference + CLOCK_RISE_PER_S * Math.max(0, nowS - this.#referenceAt);
  }

  /** Moves the offset in use towards the reference, at most CLOCK_SLEW_PER_S. */
  #follow(nowS) {
    const reference = this.#referenceNow(nowS);
    if (this.#offset === null || Math.abs(reference - this.#offset) > CLOCK_RESET_S) this.#offset = reference;
    else {
      const most = CLOCK_SLEW_PER_S * Math.max(0, nowS - this.#offsetAt);
      this.#offset += Math.max(-most, Math.min(most, reference - this.#offset));
    }
    this.#offsetAt = nowS;
  }

  /** Server time (seconds on the tick clock) at local time `nowS`, or null before the first tick. */
  serverTime(nowS) {
    if (this.#reference === null) return null;
    if (nowS > this.#offsetAt) this.#follow(nowS);
    return nowS - this.#offset;
  }

  /** Server time of a tick, or null without one. */
  tickTime(tick) {
    return Number.isFinite(tick) ? tick * this.tickS : null;
  }

  reset() {
    this.#reference = null;
    this.#referenceAt = null;
    this.#offset = null;
    this.#offsetAt = null;
    this.#lastTick = null;
    this.intervalS = null;
  }
}

export class RiderSmoother {
  #riders = new Map();
  clock = new ServerClock();

  /**
   * @param {{length: number, signedGap: (a: number, b: number) => number, wrap: (d: number) => number}} route
   * @param {{maxExtrapolationS?: number, correctionRate?: number, routeOf?: (rider: object) => object | undefined}} [options]
   *   `routeOf` finds a rider's own route (riders of other routes on the map, #14); `route` without it.
   *   `maxExtrapolationS` is the least a rider is moved on from its last snapshot; at slow snapshot
   *   rates it grows to two snapshot intervals and a bit, so one lost or late state never stops anyone.
   */
  constructor(route, { maxExtrapolationS = 0.6, correctionRate = 6, routeOf = () => undefined } = {}) {
    this.route = route;
    this.routeOf = routeOf;
    this.maxExtrapolationS = maxExtrapolationS;
    this.correctionRate = correctionRate;
  }

  /**
   * Feeds a state snapshot.
   * @param {Array<{id: number, distance: number, lane: number, speed: number}>} riders
   * @param {number} nowS time in seconds
   * @param {number} [tick] the state's server tick; without it the arrival time stands for the snapshot's time
   */
  update(riders, nowS, tick) {
    this.clock.observe(tick, nowS);
    const stamp = { at: nowS, tick: Number.isFinite(tick) ? tick : null };
    const seen = new Set();
    for (const rider of riders) {
      seen.add(rider.id);
      const entry = this.#riders.get(rider.id);
      if (!entry) {
        this.#riders.set(rider.id, { snapshot: rider, stamp, display: rider.distance, lane: rider.lane, sampledAt: nowS });
        continue;
      }
      // Onto another route (or off every route): its distances start afresh.
      if (entry.snapshot.route !== rider.route) {
        entry.display = rider.distance;
        entry.speed = 0;
        entry.accel = 0;
      } else entry.accel = this.#acceleration(entry, rider, stamp);
      entry.snapshot = rider;
      entry.stamp = stamp;
    }
    for (const id of this.#riders.keys()) if (!seen.has(id)) this.#riders.delete(id);
  }

  /**
   * Change of speed per second between a rider's last two snapshots, on the
   * server's clock. At 2 Hz a speed held for half a second and then changed
   * at once showed as a step in the rider's motion and in the speed shown.
   */
  #acceleration(entry, rider, stamp) {
    const from = this.clock.tickTime(entry.stamp.tick);
    const to = this.clock.tickTime(stamp.tick);
    if (from === null || to === null || !(to > from)) return 0;
    const accel = (rider.speed - entry.snapshot.speed) / (to - from);
    return Number.isFinite(accel) ? Math.max(-MAX_ACCEL, Math.min(MAX_ACCEL, accel)) : 0;
  }

  /** How long a snapshot is moved on with its speed at most. */
  maxAgeS() {
    const interval = this.clock.intervalS;
    return interval === null ? this.maxExtrapolationS : Math.max(this.maxExtrapolationS, 2 * interval + 0.25);
  }

  /** Seconds since the snapshot, on the server's clock when it is known. */
  #age(stamp, nowS) {
    const server = this.clock.serverTime(nowS);
    const taken = this.clock.tickTime(stamp.tick);
    const age = server !== null && taken !== null ? server - taken : nowS - stamp.at;
    return Math.min(this.maxAgeS(), Math.max(0, age));
  }

  /**
   * Returns riders with smoothed `distance` and `lane` for the given time.
   * @param {number} nowS
   */
  sample(nowS) {
    const result = [];
    for (const entry of this.#riders.values()) {
      const { snapshot } = entry;
      const route = snapshot.route === null ? OPEN_ROAD : (this.routeOf(snapshot) ?? this.route);
      const age = this.#age(entry.stamp, nowS);
      // The speed keeps changing as it did, for at most one snapshot interval, and never below 0.
      const accel = entry.accel ?? 0;
      const rampS = Math.min(age, this.clock.intervalS ?? 0, accel < 0 ? snapshot.speed / -accel : Infinity);
      const speed = snapshot.speed + accel * rampS;
      const target = route.wrap(snapshot.distance + snapshot.speed * rampS + 0.5 * accel * rampS * rampS + speed * (age - rampS));

      const dt = Math.max(0, nowS - entry.sampledAt);
      const blend = 1 - Math.exp(-this.correctionRate * dt);
      // Moved on first with the speed it was shown at, so only true errors are blended:
      // without this the shown rider trailed its target by speed / correctionRate and
      // every change of that gap showed as a change of speed.
      const predicted = route.wrap(entry.display + (entry.speed ?? 0) * dt);
      const error = route.signedGap(predicted, target);
      // Large jumps (e.g. teleport to the race start) are applied immediately.
      entry.display = Math.abs(error) > 50 ? target : route.wrap(predicted + error * blend);
      entry.speed = age < this.maxAgeS() ? speed : 0;
      entry.lane += (snapshot.lane - entry.lane) * blend;
      entry.sampledAt = nowS;

      const smoothed = { ...snapshot, distance: entry.display, lane: entry.lane, speed };
      // Off every route a rider is placed by road: move them along it the same way.
      if (snapshot.route === null && snapshot.road) smoothed.road = { ...snapshot.road, offset: snapshot.road.offset + (entry.display - snapshot.distance) };
      result.push(smoothed);
    }
    return result;
  }
}
