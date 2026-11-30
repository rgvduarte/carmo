/**
 * GOCARMO Ride: physical tilt for smart bikes (and grade simulators behind a
 * trainer) that lean the bike to the road's gradient.
 *
 * The protocol: a vendor service on the trainer with one control point that
 * takes writes and sends notifications (notifications must be on before the
 * device takes a command). Commands are an op code and little-endian data:
 *
 *   0x66 set target tilt   int16, gradient in 1/100 %   (66 2c 01 = +3 %)
 *   0x65 get target tilt · 0x67 get tilt mode · 0x68 get current tilt
 *   0x69 get tilt limits
 *
 * Answers start with 0xFE (op code, result: 1 success, 2 op code not
 * supported, 3 invalid parameter, 4 failed, 5 device not available, then
 * data); events with 0xFD (event code, data): 0x32 target tilt changed,
 * 0x33 tilt mode changed (0 unlocked, 1 locked: only the bike's own buttons
 * tilt it, 255 no tilt), 0x34 current tilt changed, 0x35/0x36 tilt limits.
 * Gathered from public open-source drivers and a sniffed trace (see
 * NOTICE.md, 30.11.2026); the device range is about −10 % to +19 %.
 *
 * `InclineControl` turns the road's gradient into gentle commands: clamped
 * to the device range and the rider's limit, moved at most TILT_RATE_PER_S,
 * sent at most every TILT_SEND_EVERY_MS and only on a change of
 * TILT_MIN_STEP, and back to level (0 %) whenever the ride is not running.
 */

import { Emitter } from "../util/emitter.js";

export const INCLINE_SERVICE = "a026ee0b-0a7d-4ab3-97fa-f1500f9feb8b";
export const INCLINE_CONTROL_POINT = "a026e037-0a7d-4ab3-97fa-f1500f9feb8b";

export const InclineOp = Object.freeze({
  GET_TARGET: 0x65,
  SET_TARGET: 0x66,
  GET_MODE: 0x67,
  GET_CURRENT: 0x68,
  GET_LIMITS: 0x69,
  EVENT: 0xfd,
  RESPONSE: 0xfe,
});

export const InclineEvent = Object.freeze({ TARGET: 0x32, MODE: 0x33, CURRENT: 0x34, LIMITS: 0x35, LIMITS_AVAILABLE: 0x36 });

const MODES = { 0: "unlocked", 1: "locked", 255: "unavailable" };

/** What the device can do when it does not say: about −10 % to +19 %. */
export const TILT_LIMITS = Object.freeze({ min: -10, max: 19 });
/** The rider's limit (climbs; descents at most as steep, and never past the device's). */
export const TILT_MAX_CHOICES = Object.freeze([5, 10, 15, 20]);
export const DEFAULT_TILT_MAX = 10;
export const TILT_RATE_PER_S = 1;
export const TILT_SEND_EVERY_MS = 1000;
export const TILT_MIN_STEP = 0.5;
/** How far ahead the road is read, in seconds of riding, so the bike moves in time. */
export const TILT_LOOKAHEAD_S = 3;

const round = (value, step = 0.1) => Math.round(value / step) * step;
const tidy = (value) => Number(round(value).toFixed(1)) || 0;

/**
 * The gradient the bike may take: inside the device's limits and the rider's
 * `max` (a climb at most `max`, a descent at most `max` down).
 */
export function clampTilt(grade, { limits = TILT_LIMITS, max = DEFAULT_TILT_MAX } = {}) {
  if (!Number.isFinite(grade)) return 0;
  const cap = max > 0 ? max : DEFAULT_TILT_MAX;
  const hi = Math.min(limits?.max ?? TILT_LIMITS.max, cap);
  const lo = Math.max(limits?.min ?? TILT_LIMITS.min, -cap);
  return tidy(Math.min(hi, Math.max(lo, grade)));
}

/** "Set target tilt": op code and the gradient in 1/100 % as int16, little-endian. */
export function encodeSetTilt(gradePercent) {
  const bytes = new Uint8Array(3);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, InclineOp.SET_TARGET);
  const value = Number.isFinite(gradePercent) ? Math.round(gradePercent * 100) : 0;
  view.setInt16(1, Math.min(TILT_LIMITS.max * 100 + 100, Math.max(TILT_LIMITS.min * 100 - 100, value)), true);
  return bytes;
}

export const encodeInclineQuery = (op) => Uint8Array.of(op);

const int16 = (view, offset) => view.getInt16(offset, true) / 100;

/** Limits as the device reports them, if they make sense. */
function limitsAt(view, offset) {
  if (view.byteLength < offset + 4) return null;
  const min = int16(view, offset);
  const max = int16(view, offset + 2);
  return min >= -30 && min <= 0 && max >= 0 && max <= 30 && max > min ? { min, max } : null;
}

/**
 * Parses a notification of the incline control point.
 * @param {DataView} view
 * @returns {{kind: "response", op: number, result: number, success: boolean, mode?: string, tilt?: number, limits?: object}
 *   | {kind: "event", event: number, mode?: string, tilt?: number, limits?: object} | {kind: "unknown"}}
 */
export function parseInclineMessage(view) {
  if (view.byteLength >= 3 && view.getUint8(0) === InclineOp.RESPONSE) {
    const op = view.getUint8(1);
    const result = view.getUint8(2);
    const parsed = { kind: "response", op, result, success: result === 1 };
    if (op === InclineOp.GET_MODE && view.byteLength >= 4) parsed.mode = MODES[view.getUint8(3)] ?? "unknown";
    if ([InclineOp.GET_TARGET, InclineOp.SET_TARGET, InclineOp.GET_CURRENT].includes(op) && view.byteLength >= 5) parsed.tilt = int16(view, 3);
    if (op === InclineOp.GET_LIMITS) parsed.limits = limitsAt(view, 3);
    return parsed;
  }
  if (view.byteLength >= 2 && view.getUint8(0) === InclineOp.EVENT) {
    const event = view.getUint8(1);
    const parsed = { kind: "event", event };
    if (event === InclineEvent.MODE && view.byteLength >= 3) parsed.mode = MODES[view.getUint8(2)] ?? "unknown";
    if ((event === InclineEvent.TARGET || event === InclineEvent.CURRENT) && view.byteLength >= 4) parsed.tilt = int16(view, 2);
    if (event === InclineEvent.LIMITS || event === InclineEvent.LIMITS_AVAILABLE) parsed.limits = limitsAt(view, 2);
    return parsed;
  }
  return { kind: "unknown" };
}

/**
 * The road's gradient a little ahead of the rider, so the bike is there when
 * the rider is. `route.gradeAt(distance)`; `speed` in m/s.
 */
export function gradeAhead(route, distance, speed, lookaheadS = TILT_LOOKAHEAD_S) {
  if (typeof route?.gradeAt !== "function" || !Number.isFinite(distance)) return 0;
  const ahead = Math.max(0, Number.isFinite(speed) ? speed : 0) * lookaheadS;
  const grade = route.gradeAt(distance + ahead);
  return Number.isFinite(grade) ? grade : 0;
}

/**
 * Drives the bike's tilt from the road, gently. `follow(grade)` while riding,
 * `follow(null)` when not; `setEnabled(false)` levels and then stays quiet.
 * Emits "change" ({current, target, sent}) and "error".
 */
export class InclineControl extends Emitter {
  enabled = false;
  /** Paused from outside (hidden page): level until released. */
  held = false;
  max = DEFAULT_TILT_MAX;
  /** The road's gradient to follow; null: not riding, so level. */
  want = null;
  /** The smoothed gradient being commanded. */
  current = 0;
  /** The last gradient sent; null: nothing sent yet (we don't know where the bike is). */
  sent = null;
  #sentAt = -Infinity;
  #lastTick = null;
  #resend = false;
  #timer = null;

  /**
   * @param {{send: (grade: number) => Promise<void> | void, limits?: () => ({min: number, max: number} | null),
   *   now?: () => number, setInterval?: Function, clearInterval?: Function, tickMs?: number,
   *   ratePerS?: number, sendEveryMs?: number, minStep?: number}} deps
   */
  constructor({
    send,
    limits = () => null,
    now = () => Date.now(),
    setInterval: schedule = (fn, ms) => globalThis.setInterval(fn, ms),
    clearInterval: cancel = (id) => globalThis.clearInterval(id),
    tickMs = 250,
    ratePerS = TILT_RATE_PER_S,
    sendEveryMs = TILT_SEND_EVERY_MS,
    minStep = TILT_MIN_STEP,
  }) {
    super();
    Object.assign(this, { sendTilt: send, limits, now, ratePerS, sendEveryMs, minStep });
    this.cancel = cancel;
    this.#timer = schedule(() => this.tick(), tickMs);
  }

  /** Where the bike is headed: the road while on and riding, else level. */
  get target() {
    if (!this.enabled || this.held || this.want === null) return 0;
    return clampTilt(this.want, { limits: this.limits() ?? TILT_LIMITS, max: this.max });
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this.#changed();
  }

  setMax(max) {
    if (Number.isFinite(max) && max > 0) this.max = max;
  }

  /** @param {number | null} grade the road's gradient while riding, null when not */
  follow(grade) {
    this.want = Number.isFinite(grade) ? grade : null;
  }

  hold(held) {
    this.held = Boolean(held);
  }

  /** The device says where it is: used until we have sent anything ourselves. */
  observe(tilt) {
    if (this.sent === null && Number.isFinite(tilt)) this.current = tidy(tilt);
  }

  /** After a reconnect the bike may have lost the command: send again on the next tick. */
  resync() {
    this.#resend = this.sent !== null;
  }

  /** Level now, without the ramp (the bike's own motor sets the pace); a safety stop. */
  levelNow() {
    this.want = null;
    this.current = 0;
    this.#write(0);
    this.#changed();
  }

  tick() {
    const now = this.now();
    const dt = this.#lastTick === null ? 0 : Math.max(0, (now - this.#lastTick) / 1000);
    this.#lastTick = now;
    // Never touched the bike and not asked to: stay quiet.
    if (this.sent === null && !this.enabled) return;
    const target = this.target;
    const most = this.ratePerS * dt;
    const before = this.current;
    // Unrounded here, so the ramp keeps its rate; rounded to 0.1 % when sent.
    this.current += Math.min(most, Math.max(-most, target - this.current));
    if (Math.abs(target - this.current) < 1e-6) this.current = target;
    if (this.current !== before) this.#changed();
    if (now - this.#sentAt < this.sendEveryMs) return;
    // Small changes wait for TILT_MIN_STEP; level is always sent exactly.
    const value = tidy(this.current);
    const levelled = target === 0 && this.current === 0 && this.sent !== 0;
    const moved = this.sent === null || Math.abs(value - this.sent) >= this.minStep - 1e-9;
    if (levelled || moved || this.#resend) this.#write(value);
  }

  #write(grade) {
    this.sent = grade;
    this.#sentAt = this.now();
    this.#resend = false;
    try {
      Promise.resolve(this.sendTilt(grade)).catch((error) => this.emit("error", error));
    } catch (error) {
      this.emit("error", error);
    }
    this.#changed();
  }

  #changed() {
    this.emit("change", { current: tidy(this.current), target: this.target, sent: this.sent });
  }

  dispose() {
    this.cancel(this.#timer);
    this.#timer = null;
  }
}

/**
 * «Test tilt»: 0 %, then +3 %, then 0 % again, each after the rider agrees.
 * Every write and answer goes into the device log. Always ends level, even
 * when the rider stops after the climb.
 * @param {{trainer: {setTilt: Function, queryIncline?: Function, tilt?: object}, ask: (step: string) => Promise<boolean>,
 *   wait?: (ms: number) => Promise<void>, log?: {info: Function} | null, settleMs?: number}} deps
 * @returns {Promise<"done" | "cancelled">}
 */
export async function runTiltTest({ trainer, ask, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), log = null, settleMs = 6000 }) {
  log?.info("Tilt test: start");
  if (!(await ask("level"))) {
    log?.info("Tilt test: cancelled before the first move");
    return "cancelled";
  }
  let climbed = false;
  try {
    await trainer.queryIncline?.();
    log?.info(`Tilt test: mode ${trainer.tilt?.mode ?? "unknown"}, limits ${JSON.stringify(trainer.tilt?.limits ?? null)}`);
    await trainer.setTilt(0);
    await wait(settleMs);
    if (!(await ask("climb"))) return "cancelled";
    climbed = true;
    await trainer.setTilt(3);
    await wait(settleMs);
    log?.info(`Tilt test: device reports ${trainer.tilt?.current ?? "nothing"} % after +3 %`);
    const moved = await ask("back");
    log?.info(`Tilt test: the rider says the bike ${moved ? "tilted" : "did not tilt"}`);
    return "done";
  } finally {
    // Level in any case.
    await Promise.resolve(trainer.setTilt(0)).catch((error) => log?.info(`Tilt test: levelling failed (${error.message})`));
    if (climbed) await wait(settleMs);
    log?.info(`Tilt test: end, device reports ${trainer.tilt?.current ?? "nothing"} %`);
  }
}
