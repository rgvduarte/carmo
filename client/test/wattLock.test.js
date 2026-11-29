// GOCARMO Ride: the W Lock control on the ride HUD (js/view/wattLock.js), on a small fake DOM.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWattLock, wattLockModel, toggleWattLock, HOLD_DELAY_MS, HOLD_REPEAT_MS } from "../public/js/view/wattLock.js";
import { ERG_LIMITS, TrainingControl } from "../public/js/ride/trainingControl.js";
import { bindKeyboard, KEY_BINDINGS } from "../public/js/input/keyboard.js";
import { steady } from "../public/js/ride/workout.js";
import { setLocale } from "../public/js/i18n/i18n.js";
import en from "../public/js/i18n/en.js";
import de from "../public/js/i18n/de.js";
import pt from "../public/js/i18n/pt.js";

afterEach(() => setLocale("en"));

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

function fakeEl() {
  const listeners = {};
  const attributes = {};
  return {
    hidden: false,
    disabled: false,
    title: "",
    textContent: "",
    dataset: {},
    setAttribute(name, value) {
      attributes[name] = String(value);
    },
    getAttribute: (name) => attributes[name] ?? null,
    addEventListener(type, fn) {
      (listeners[type] ??= []).push(fn);
    },
    fire(type, event = {}) {
      for (const fn of listeners[type] ?? []) fn({ preventDefault() {}, ...event });
    },
    /** A click from the keyboard or a script: `detail` 0. */
    click() {
      if (!this.disabled) this.fire("click", { detail: 0 });
    },
  };
}

/** Manual timers: `advance(ms)` runs what is due, in order. */
function fakeTimers() {
  let now = 0;
  let nextId = 1;
  const pending = new Map();
  return {
    setTimeout: (fn, ms) => {
      const id = nextId++;
      pending.set(id, { fn, at: now + ms });
      return id;
    },
    clearTimeout: (id) => pending.delete(id),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...pending.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
  };
}

function setup({ canControl = true, testing = false } = {}) {
  const training = new TrainingControl({ ftp: 250, canControl });
  const elements = { root: fakeEl(), toggle: fakeEl(), down: fakeEl(), up: fakeEl(), value: fakeEl() };
  const timers = fakeTimers();
  const state = { testing };
  const lock = createWattLock(elements, { training, isTesting: () => state.testing, ...timers });
  // As main.js does: every training change re-renders the menu and the HUD.
  const changes = [];
  training.on("change", () => {
    changes.push(training.mode);
    lock.render();
  });
  lock.render();
  return { training, ...elements, timers, lock, changes, state };
}

test("the HUD toggle switches the training mode the menu shows, both ways", () => {
  const { training, root, toggle, value, changes } = setup();
  assert.equal(training.mode, "sim");
  assert.equal(root.hidden, false);
  assert.equal(root.dataset.on, "false");
  assert.equal(toggle.getAttribute("aria-pressed"), "false");
  assert.equal(value.textContent, "150 W");

  toggle.click();
  assert.equal(training.mode, "erg", "on: ERG at the shown target");
  assert.deepEqual(training.command(() => ({ grade: 3 })), { power: 150 });
  assert.equal(root.dataset.on, "true");
  assert.equal(toggle.getAttribute("aria-pressed"), "true");
  assert.deepEqual(changes, ["erg"], "one change event: the menu re-renders from the same state");

  // The menu's Road button turns it off; the HUD follows.
  training.setMode("sim");
  assert.equal(root.dataset.on, "false");
  // The menu's ERG button turns it on; the HUD follows.
  training.setMode("erg");
  assert.equal(root.dataset.on, "true");
  toggle.click();
  assert.equal(training.mode, "sim", "off: back to the road");
  assert.deepEqual(training.command(() => ({ grade: 3 })), { grade: 3 });
});

test("main.js draws the menu's mode buttons and the HUD lock from the one TrainingControl", () => {
  const main = read("../public/js/main.js");
  assert.match(main, /\$\("mode-erg"\)\.addEventListener\("click", \(\) => training\.setMode\("erg"\)\)/);
  assert.match(main, /app\.wattLock = createWattLock\([^;]*\{ training,/s);
  const render = main.slice(main.indexOf("function renderTraining("), main.indexOf("function resetWorkoutHud("));
  assert.match(render, /\$\("mode-erg"\)\.setAttribute\("aria-pressed", String\(erg\)\)/);
  assert.match(render, /app\.wattLock\?\.render\(\)/);
  assert.match(main, /training\.on\("change", \(\) => \{\s*renderTraining/);
});

test("− and + move the target by 5 W within the ERG limits, also before locking", () => {
  const { training, down, up, value } = setup();
  up.click();
  assert.equal(training.ergTarget, 155);
  assert.equal(training.mode, "sim", "setting the target does not lock it");
  assert.equal(value.textContent, "155 W");
  down.click();
  down.click();
  assert.equal(training.ergTarget, 145);
  up.click();
  assert.equal(training.ergTarget, 150);

  training.ergTarget = ERG_LIMITS.min + ERG_LIMITS.step;
  down.click();
  down.click();
  assert.equal(training.ergTarget, ERG_LIMITS.min);
  assert.equal(down.disabled, true, "at the floor − is off");
  training.ergTarget = ERG_LIMITS.max - ERG_LIMITS.step;
  up.click();
  up.click();
  assert.equal(training.ergTarget, ERG_LIMITS.max);
  assert.equal(up.disabled, true, "at the ceiling + is off");
  assert.equal(down.disabled, false);
});

test("holding + repeats after a pause and stops on release; the pointer's click is not counted twice", () => {
  const { training, up, timers } = setup();
  training.setMode("erg");
  up.fire("pointerdown", { button: 0, pointerId: 1 });
  assert.equal(training.ergTarget, 155, "one step at once");
  timers.advance(HOLD_DELAY_MS - 1);
  assert.equal(training.ergTarget, 155);
  timers.advance(1 + HOLD_REPEAT_MS * 3);
  assert.equal(training.ergTarget, 175, "then one step per repeat");
  up.fire("pointerup", { pointerId: 1 });
  up.fire("click", { detail: 1 });
  timers.advance(2000);
  assert.equal(training.ergTarget, 175, "released: no more steps, the click adds none");
  // A cancelled touch stops it too, and the hold stops by itself at the ceiling.
  training.ergTarget = ERG_LIMITS.max - 2 * ERG_LIMITS.step;
  up.fire("pointerdown", { button: 0, pointerId: 2 });
  timers.advance(10_000);
  assert.equal(training.ergTarget, ERG_LIMITS.max);
  up.fire("pointercancel", {});
});

test("the K key toggles the lock (L stays the layout)", () => {
  assert.equal(KEY_BINDINGS.KeyK, "toggleWattLock");
  assert.equal(KEY_BINDINGS.KeyL, "cycleLayout");
  assert.equal(Object.values(KEY_BINDINGS).filter((action) => action === "toggleWattLock").length, 1);
  const { training, toggle } = setup();
  const target = fakeEl();
  bindKeyboard(target, { toggleWattLock: () => toggle.click() });
  target.fire("keydown", { code: "KeyK", target: { tagName: "BODY" } });
  assert.equal(training.mode, "erg");
  target.fire("keydown", { code: "KeyK", target: { tagName: "INPUT" } });
  assert.equal(training.mode, "erg", "not while typing");
  // ↑/↓ in ERG already move the same target.
  assert.equal(KEY_BINDINGS.ArrowUp, "powerUp");
});

test("hidden while a workout drives the target, and during the FTP ramp", () => {
  const { training, root, state, lock } = setup();
  training.setMode("erg");
  training.startWorkout({ name: "Test", segments: [steady(300, 0.8)] });
  assert.equal(root.hidden, true, "a workout drives ERG");
  assert.equal(training.stepErgTarget(+1), false, "and the target can't be stepped under it");
  training.stopWorkout();
  assert.equal(root.hidden, false);
  state.testing = true;
  lock.render();
  assert.equal(root.hidden, true, "the ramp test drives ERG");
  assert.equal(wattLockModel(training, { testing: true }).hidden, true);
});

test("a trainer that can't hold a target: disabled, with the menu's reason, and the toggle does nothing", () => {
  const { training, root, toggle, down, up } = setup({ canControl: false });
  assert.equal(root.hidden, false);
  assert.equal(root.dataset.disabled, "true");
  assert.equal(toggle.disabled, true);
  assert.equal(down.disabled, true);
  assert.equal(up.disabled, true);
  assert.equal(toggle.title, en["training.noHold"]);
  assert.equal(toggleWattLock(training), false);
  assert.equal(training.mode, "sim");
  setLocale("pt");
  assert.equal(wattLockModel(training).reason, pt["training.noHold"]);
});

test("the simulated trainer can hold a target, so the lock works with it", async () => {
  const { SimulatedTrainer } = await import("../public/js/ble/devices.js");
  const trainer = new SimulatedTrainer({ setInterval: () => 0, clearInterval: () => {} });
  assert.notEqual(trainer.canControlResistance, false);
  const { training, toggle } = setup({ canControl: trainer.canControlResistance !== false });
  toggle.click();
  const command = training.command(() => ({ grade: 0 }));
  await trainer.setTargetPower(command.power);
  assert.equal(trainer.reading().power, 150);
});

test("labels in the three languages: W Lock as the brand label, the aria-labels translated", () => {
  for (const dict of [en, pt, de]) assert.equal(dict["ride.wLock"], "W Lock");
  assert.equal(pt["ride.wLockAria"], "Bloquear potência");
  assert.equal(pt["ride.wLockDown"], "Baixar alvo");
  assert.equal(pt["ride.wLockUp"], "Subir alvo");
  assert.equal(en["ride.wLockAria"], "Lock power");
  assert.equal(de["ride.wLockAria"], "Leistung sperren");
  for (const key of ["ride.wLockAria", "ride.wLockDown", "ride.wLockUp", "ride.wLockTitle", "drawer.wLockHint"]) {
    assert.ok(en[key] && pt[key] && de[key], key);
  }
  const html = read("../public/index.html");
  assert.match(html, /id="w-lock"[^>]*class|class="w-lock route-only" id="w-lock"/, "not in the studio");
  assert.match(html, /id="w-lock-toggle"[^>]*data-i18n-attr="aria-label:ride\.wLockAria"/);
});
