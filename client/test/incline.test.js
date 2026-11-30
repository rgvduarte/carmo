// GOCARMO Ride: physical tilt — the incline protocol, the gentle controller,
// the trainer's incline control point on a fake device, the test and the panel.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TILT_MAX,
  INCLINE_CONTROL_POINT,
  INCLINE_SERVICE,
  InclineControl,
  TILT_LOOKAHEAD_S,
  clampTilt,
  encodeSetTilt,
  gradeAhead,
  parseInclineMessage,
  runTiltTest,
} from "../public/js/ble/incline.js";
import { SmartTrainer } from "../public/js/ble/devices.js";
import { DeviceLog } from "../public/js/ble/deviceLog.js";
import { DEFAULT_PROFILE } from "../public/js/profile/profileStore.js";
import { formatTilt, tiltView } from "../public/js/view/tiltPanel.js";
import { dataView, fakeScheduler, squareRoute } from "./helpers.js";
import { fakeTrainer } from "./fakeBluetooth.js";

const FTMS = 0x1826;
const BIKE_DATA = 0x2ad2;
const CONTROL = 0x2ad9;
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

// --- Protocol -------------------------------------------------------------

test("set tilt is 0x66 and the gradient in 1/100 % as little-endian int16", () => {
  assert.deepEqual([...encodeSetTilt(3)], [0x66, 0x2c, 0x01]);
  assert.deepEqual([...encodeSetTilt(0)], [0x66, 0x00, 0x00]);
  // The values of a sniffed trace: +19 % and −10 %.
  assert.deepEqual([...encodeSetTilt(19)], [0x66, 0x6c, 0x07]);
  assert.deepEqual([...encodeSetTilt(-10)], [0x66, 0x18, 0xfc]);
  assert.deepEqual([...encodeSetTilt(2.55)], [0x66, 0xff, 0x00]);
  assert.deepEqual([...encodeSetTilt(Number.NaN)], [0x66, 0x00, 0x00]);
  // Even unclamped input stays near the device's range.
  assert.equal(new DataView(encodeSetTilt(500).buffer).getInt16(1, true), 2000);
});

test("parses answers and events of the incline control point", () => {
  assert.deepEqual(parseInclineMessage(dataView([0xfd, 0x33, 0x01])), { kind: "event", event: 0x33, mode: "locked" });
  assert.deepEqual(parseInclineMessage(dataView([0xfd, 0x33, 0x00])), { kind: "event", event: 0x33, mode: "unlocked" });
  assert.deepEqual(parseInclineMessage(dataView([0xfd, 0x34, 0x2c, 0x01])), { kind: "event", event: 0x34, tilt: 3 });
  assert.deepEqual(parseInclineMessage(dataView([0xfd, 0x34, 0x06, 0xff])), { kind: "event", event: 0x34, tilt: -2.5 });
  assert.deepEqual(parseInclineMessage(dataView([0xfd, 0x36, 0x18, 0xfc, 0xd0, 0x07])), { kind: "event", event: 0x36, limits: { min: -10, max: 20 } });
  assert.deepEqual(parseInclineMessage(dataView([0xfe, 0x67, 0x01, 0xff])), { kind: "response", op: 0x67, result: 1, success: true, mode: "unavailable" });
  assert.deepEqual(parseInclineMessage(dataView([0xfe, 0x66, 0x02])), { kind: "response", op: 0x66, result: 2, success: false });
  assert.deepEqual(parseInclineMessage(dataView([0x80, 0x11, 0x01])), { kind: "unknown" });
  // Nonsense limits are ignored.
  assert.equal(parseInclineMessage(dataView([0xfd, 0x35, 0x10, 0x27, 0x00, 0x00])).limits, null);
});

test("clamps to the device's range and the rider's limit", () => {
  assert.equal(clampTilt(25), DEFAULT_TILT_MAX);
  assert.equal(clampTilt(25, { max: 20 }), 19, "the device's +19 %");
  assert.equal(clampTilt(-15, { max: 20 }), -10, "the device's −10 %");
  assert.equal(clampTilt(-8, { max: 5 }), -5, "descents at most the limit too");
  assert.equal(clampTilt(7, { limits: { min: -5, max: 6 }, max: 20 }), 6, "limits the device reports");
  assert.equal(clampTilt(Number.NaN), 0);
  assert.equal(clampTilt(3.04), 3);
});

test("reads the road a little ahead of the rider", () => {
  const route = squareRoute();
  // 250 m flat, then 4 % up: 10 m/s × 3 s ahead of 240 m is on the climb.
  assert.ok(Math.abs(gradeAhead(route, 100, 10)) < 0.01);
  assert.ok(gradeAhead(route, 240, 10) > 3.5, "on the climb already");
  assert.equal(gradeAhead(route, 240, 10), route.gradeAt(240 + 10 * TILT_LOOKAHEAD_S));
  assert.equal(gradeAhead(null, 10, 10), 0);
  assert.equal(gradeAhead(route, Number.NaN, 10), 0);
});

// --- The controller -------------------------------------------------------

function controller(options = {}) {
  const clock = { t: 0 };
  const scheduler = fakeScheduler();
  const sent = [];
  const control = new InclineControl({ send: (grade) => sent.push({ grade, at: clock.t }), now: () => clock.t, ...scheduler, ...options });
  /** Advances `seconds` in ticks of 250 ms. */
  const run = (seconds) => {
    for (let i = 0; i < seconds * 4; i += 1) {
      clock.t += 250;
      scheduler.fire();
    }
  };
  scheduler.fire();
  return { control, sent, run, clock, scheduler };
}

test("never touches a bike it was not asked to tilt", () => {
  const { control, sent, run } = controller();
  control.follow(8);
  run(10);
  assert.deepEqual(sent, []);
});

test("ramps to the road at most 1 % a second, in steps of 0.5 % at most once a second", () => {
  const { control, sent, run } = controller();
  control.setEnabled(true);
  control.follow(6);
  run(10);
  assert.ok(sent.length >= 6 && sent.length <= 11, `${sent.length} writes`);
  assert.equal(sent.at(-1).grade, 6);
  for (let i = 1; i < sent.length; i += 1) {
    const dt = (sent[i].at - sent[i - 1].at) / 1000;
    assert.ok(dt >= 1, "at most one write a second");
    assert.ok(Math.abs(sent[i].grade - sent[i - 1].grade) <= dt * 1 + 1e-9, "no faster than 1 %/s");
    assert.ok(Math.abs(sent[i].grade - sent[i - 1].grade) >= 0.5 - 1e-9, "only changes of 0.5 % or more");
  }
});

test("small wobbles of the road send nothing", () => {
  const { control, sent, run } = controller();
  control.setEnabled(true);
  control.follow(4);
  run(8);
  const before = sent.length;
  for (const grade of [4.2, 3.9, 4.3, 4.1, 3.8]) {
    control.follow(grade);
    run(1);
  }
  assert.equal(sent.length, before);
});

test("clamps the road to the rider's limit", () => {
  const { control, sent, run } = controller();
  control.setMax(5);
  control.setEnabled(true);
  control.follow(14);
  run(15);
  assert.equal(Math.max(...sent.map((s) => s.grade)), 5);
  control.follow(-14);
  run(15);
  assert.equal(Math.min(...sent.map((s) => s.grade)), -5);
});

test("levels gently when the ride pauses or ends, exactly to 0 %", () => {
  const { control, sent, run } = controller();
  control.setEnabled(true);
  control.follow(5);
  run(8);
  control.follow(null);
  run(3);
  assert.ok(sent.at(-1).grade > 0, "still on the way down: no jump");
  run(5);
  assert.equal(sent.at(-1).grade, 0);
  assert.equal(control.current, 0);
});

test("switching off levels the bike, then stays quiet", () => {
  const { control, sent, run } = controller();
  control.setEnabled(true);
  control.follow(4);
  run(6);
  control.setEnabled(false);
  run(6);
  assert.equal(sent.at(-1).grade, 0);
  const count = sent.length;
  control.follow(9);
  run(10);
  assert.equal(sent.length, count, "off: the road no longer moves it");
});

test("a hidden page holds the bike level until it is back", () => {
  const { control, sent, run } = controller();
  control.setEnabled(true);
  control.follow(3);
  run(5);
  control.hold(true);
  run(5);
  assert.equal(sent.at(-1).grade, 0);
  control.hold(false);
  run(5);
  // Within the last step: changes under 0.5 % are not sent (about the device's resolution).
  assert.ok(Math.abs(sent.at(-1).grade - 3) < 0.5, `${sent.at(-1).grade}`);
});

test("«Level» sends 0 % at once", () => {
  const { control, sent, run } = controller();
  control.setEnabled(true);
  control.follow(8);
  run(10);
  control.setEnabled(false);
  control.levelNow();
  assert.equal(sent.at(-1).grade, 0);
  assert.equal(control.current, 0);
  const count = sent.length;
  run(5);
  assert.equal(sent.length, count);
});

test("sends again after a reconnect; starts from where the bike says it is", () => {
  const { control, sent, run } = controller();
  control.observe(4);
  control.setEnabled(true);
  control.follow(4);
  run(2);
  assert.deepEqual(sent.map((s) => s.grade), [4], "no ramp from 0 when the bike is already at 4 %");
  control.resync();
  run(1.25);
  assert.deepEqual(sent.map((s) => s.grade), [4, 4]);
});

test("a failed write is reported, not thrown", async () => {
  const scheduler = fakeScheduler();
  const control = new InclineControl({ send: () => Promise.reject(new Error("GATT")), ...scheduler, now: () => 0 });
  const errors = [];
  control.on("error", (error) => errors.push(error.message));
  control.levelNow();
  await settle();
  assert.deepEqual(errors, ["GATT"]);
  control.dispose();
  assert.equal(scheduler.active, 0);
});

// --- The trainer's incline control point -----------------------------------

function tiltBike({ answers = true, options = {} } = {}) {
  const fake = fakeTrainer({
    name: "Smart Bike",
    services: {
      [FTMS]: { [BIKE_DATA]: {}, [CONTROL]: {} },
      [INCLINE_SERVICE]: { [INCLINE_CONTROL_POINT]: options },
    },
  });
  const incline = fake.characteristics[INCLINE_CONTROL_POINT];
  const control = fake.characteristics[CONTROL];
  control.onWrite = (bytes, c) => queueMicrotask(() => c.notify([0x80, bytes[0], 0x01]));
  incline.onWrite = (bytes, c) => {
    if (!c.notifying) throw new Error("notifications off");
    if (!answers) return;
    queueMicrotask(() => {
      if (bytes[0] === 0x67) c.notify([0xfe, 0x67, 0x01, 0x00]);
      if (bytes[0] === 0x69) c.notify([0xfe, 0x69, 0x01, 0x18, 0xfc, 0x6c, 0x07]);
      if (bytes[0] === 0x66) c.notify([0xfd, 0x32, bytes[1], bytes[2]]);
    });
  };
  return { ...fake, incline };
}

test("a bike with the incline service can tilt: notifications on, then mode, limits and tilt asked", async () => {
  const bike = tiltBike();
  const log = new DeviceLog();
  const trainer = await SmartTrainer.connect(bike.bluetooth, { log });
  await settle();
  assert.equal(trainer.canTilt, true);
  assert.equal(bike.incline.notifying, true);
  assert.deepEqual(bike.incline.writes, [[0x67], [0x69], [0x68]]);
  assert.equal(trainer.tilt.mode, "unlocked");
  assert.deepEqual(trainer.tilt.limits, { min: -10, max: 19 });
  assert.ok(log.report().includes("Incline → 67"));
  assert.ok(log.report().includes("Incline ← fe 67 01 00"));
});

test("a trainer without the service cannot tilt and setTilt does nothing", async () => {
  const fake = fakeTrainer({ services: { [FTMS]: { [BIKE_DATA]: {}, [CONTROL]: {} } } });
  const trainer = await SmartTrainer.connect(fake.bluetooth);
  assert.equal(trainer.canTilt, false);
  await trainer.setTilt(5);
  assert.equal(trainer.tilt.permission, true);
});

test("tilt writes go out without response, queue behind resistance, and only the latest waits", async () => {
  const bike = tiltBike();
  const trainer = await SmartTrainer.connect(bike.bluetooth);
  await settle();
  bike.incline.writes.length = 0;
  // Resistance and tilt at once: one GATT operation at a time, no "already in progress".
  await Promise.all([trainer.setGrade(4), trainer.setTilt(1), trainer.setTilt(2), trainer.setTilt(3)]);
  // The tilts waiting together collapse into the latest.
  assert.deepEqual(bike.incline.writes, [[0x66, 0x2c, 0x01]]);
  assert.equal(bike.characteristics[CONTROL].writes.at(-1)[0], 0x11, "the grade went out too");
  await settle();
  assert.equal(trainer.tilt.target, 3);
});

test("with response where the characteristic says so, and clamped to the reported limits", async () => {
  const bike = tiltBike();
  bike.incline.properties = { write: true, writeWithoutResponse: false, notify: true };
  bike.incline.writeValueWithoutResponse = () => Promise.reject(new Error("not permitted"));
  const trainer = await SmartTrainer.connect(bike.bluetooth);
  await settle();
  await trainer.setTilt(30);
  assert.deepEqual(bike.incline.writes.at(-1), [0x66, 0x6c, 0x07]);
});

test("a locked bike says so; one without tilt behind the service hides it", async () => {
  const bike = tiltBike();
  const trainer = await SmartTrainer.connect(bike.bluetooth);
  await settle();
  const seen = [];
  trainer.on("tilt", (tilt) => seen.push(tilt.mode));
  bike.incline.notify([0xfd, 0x33, 0x01]);
  assert.equal(trainer.tilt.mode, "locked");
  assert.equal(trainer.canTilt, true, "locked still shows the setting, with a note");
  bike.incline.notify([0xfe, 0x66, 0x02]);
  assert.equal(trainer.canTilt, false);
  assert.deepEqual(seen, ["locked", "unavailable"]);
});

test("the browser not granting the service is told apart from a device without it", async () => {
  const bike = tiltBike();
  const connect = bike.device.gatt.connect;
  bike.device.gatt.connect = async () => {
    const server = await connect();
    return {
      async getPrimaryService(uuid) {
        if (uuid === INCLINE_SERVICE) throw Object.assign(new Error("Origin is not allowed to access the service."), { name: "SecurityError" });
        return server.getPrimaryService(uuid);
      },
    };
  };
  const trainer = await SmartTrainer.open(bike.device);
  assert.equal(trainer.canTilt, false);
  assert.equal(trainer.tilt.permission, false);
});

test("a failed tilt write fails only that tilt, resistance carries on", async () => {
  const bike = tiltBike();
  const trainer = await SmartTrainer.connect(bike.bluetooth);
  await settle();
  bike.incline.failWrite = true;
  await assert.rejects(trainer.setTilt(2), /not permitted/);
  await trainer.setGrade(3);
  assert.equal(bike.characteristics[CONTROL].writes.at(-1)[0], 0x11);
});

test("the controller on a real (fake) bike: ramps, then levels when the ride stops", async () => {
  const bike = tiltBike();
  const trainer = await SmartTrainer.connect(bike.bluetooth);
  await settle();
  bike.incline.writes.length = 0;
  const clock = { t: 0 };
  const scheduler = fakeScheduler();
  const control = new InclineControl({ send: (grade) => trainer.setTilt(grade), now: () => clock.t, ...scheduler });
  control.setEnabled(true);
  control.follow(2);
  for (let i = 0; i < 16; i += 1) {
    clock.t += 250;
    scheduler.fire();
    await settle();
  }
  control.follow(null);
  for (let i = 0; i < 16; i += 1) {
    clock.t += 250;
    scheduler.fire();
    await settle();
  }
  const grades = bike.incline.writes.map((bytes) => new DataView(Uint8Array.from(bytes).buffer).getInt16(1, true) / 100);
  assert.equal(Math.max(...grades), 2);
  assert.equal(grades.at(-1), 0);
});

// --- «Test tilt» ------------------------------------------------------------

function testDevice() {
  const writes = [];
  return { writes, tilt: { mode: "unlocked", limits: null, current: null }, setTilt: async (grade) => writes.push(grade), queryIncline: async () => writes.push("query") };
}

test("the test goes 0 %, +3 %, 0 % with the rider's go-ahead, and logs it", async () => {
  const device = testDevice();
  const log = new DeviceLog();
  const asked = [];
  const result = await runTiltTest({ trainer: device, log, wait: async () => {}, ask: async (step) => (asked.push(step), true) });
  assert.equal(result, "done");
  assert.deepEqual(asked, ["level", "climb", "back"]);
  assert.deepEqual(device.writes, ["query", 0, 3, 0]);
  assert.match(log.report(), /Tilt test: the rider says the bike tilted/);
});

test("stopping before the climb still ends level; stopping at once moves nothing", async () => {
  const device = testDevice();
  const result = await runTiltTest({ trainer: device, wait: async () => {}, ask: async (step) => step === "level" });
  assert.equal(result, "cancelled");
  assert.deepEqual(device.writes, ["query", 0, 0]);
  const untouched = testDevice();
  assert.equal(await runTiltTest({ trainer: untouched, wait: async () => {}, ask: async () => false }), "cancelled");
  assert.deepEqual(untouched.writes, []);
});

test("a failing step still levels the bike", async () => {
  const device = testDevice();
  let first = true;
  device.setTilt = async (grade) => {
    device.writes.push(grade);
    if (grade === 3 && first) {
      first = false;
      throw new Error("GATT");
    }
  };
  await assert.rejects(runTiltTest({ trainer: device, wait: async () => {}, ask: async () => true }), /GATT/);
  assert.equal(device.writes.at(-1), 0);
});

// --- The panel --------------------------------------------------------------

test("the setting shows only for a bike that can tilt, and is off until turned on", () => {
  assert.equal(DEFAULT_PROFILE.physicalTilt, false);
  const profile = { ...DEFAULT_PROFILE };
  assert.equal(tiltView({ trainer: null, control: null, profile }).visible, false);
  assert.equal(tiltView({ trainer: { canTilt: false, tilt: { permission: true } }, profile }).visible, false);
  const bike = { canTilt: true, tilt: { mode: "unlocked", current: 2.5, permission: true } };
  const view = tiltView({ trainer: bike, control: { sent: 2, target: 3, current: 2.5 }, profile });
  assert.equal(view.visible, true);
  assert.equal(view.on, false);
  assert.equal(view.now, "+2.5\u00a0%");
  assert.equal(view.testDisabled, false);
  assert.equal(tiltView({ trainer: bike, profile: { ...profile, physicalTilt: true } }).on, true);
  assert.equal(tiltView({ trainer: bike, profile, riding: true }).testDisabled, true, "no test while riding");
});

test("the panel explains a locked bike and a service the browser holds back", () => {
  const profile = { ...DEFAULT_PROFILE };
  const locked = tiltView({ trainer: { canTilt: true, tilt: { mode: "locked", permission: true } }, profile });
  assert.match(locked.note, /locked/);
  const blocked = tiltView({ trainer: { canTilt: false, tilt: { mode: "unknown", permission: false } }, profile });
  assert.equal(blocked.visible, true);
  assert.equal(blocked.toggleDisabled, true);
  assert.match(blocked.note, /Connect/);
});

test("formats the tilt with a sign", () => {
  assert.equal(formatTilt(3), "+3.0\u00a0%");
  assert.equal(formatTilt(-2.5), "−2.5\u00a0%");
  assert.equal(formatTilt(0.01), "0.0\u00a0%");
  assert.equal(formatTilt(Number.NaN), "–");
});
