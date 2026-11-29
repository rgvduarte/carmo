// GOCARMO Ride: the in-ride metrics panel (DOM on a small fake document).
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createMetricsPanel, metricsModel, METRICS_PANEL_KEY } from "../public/js/view/metricsPanel.js";
import { RideMetrics } from "../public/js/ride/rideMetrics.js";
import { setLocale } from "../public/js/i18n/i18n.js";
import { setUnits } from "../public/js/util/format.js";
import { RouteGeometry } from "../public/js/route/geometry.js";
import { bindKeyboard, KEY_BINDINGS } from "../public/js/input/keyboard.js";

afterEach(() => {
  setLocale("en");
  setUnits("metric");
});

function fakeEl(tag = "div") {
  const listeners = {};
  const attributes = {};
  const el = {
    tagName: tag.toUpperCase(),
    children: [],
    textContent: "",
    className: "",
    hidden: false,
    dataset: {},
    style: {},
    title: "",
    writes: 0,
    append(...kids) {
      el.children.push(...kids);
    },
    replaceChildren(...kids) {
      el.children = [...kids];
    },
    setAttribute(name, value) {
      attributes[name] = String(value);
    },
    getAttribute: (name) => attributes[name] ?? null,
    addEventListener(type, fn) {
      (listeners[type] ??= []).push(fn);
    },
    click() {
      for (const fn of listeners.click ?? []) fn({});
    },
    fire(type, event) {
      for (const fn of listeners[type] ?? []) fn(event);
    },
    /** Every element below, depth first. */
    all() {
      return el.children.flatMap((kid) => [kid, ...kid.all()]);
    },
    find(className) {
      return el.all().find((node) => node.className.split(" ").includes(className));
    },
    findAll(className) {
      return el.all().filter((node) => node.className.split(" ").includes(className));
    },
  };
  // Count text writes, to check that unchanged values are skipped.
  let text = "";
  Object.defineProperty(el, "textContent", {
    get: () => text,
    set: (value) => {
      text = value;
      el.writes += 1;
    },
  });
  return el;
}

const fakeDoc = { createElement: (tag) => fakeEl(tag) };
function fakeStorage(initial = {}) {
  const data = { ...initial };
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => (data[k] = v), data };
}

const T0 = Date.UTC(2026, 10, 29, 10, 0, 0);
function snapshotOf(powers) {
  const metrics = new RideMetrics();
  powers.forEach((power, i) => metrics.add({ t: T0 + i * 1000, power }));
  return metrics.snapshot();
}

/** The value shown in the cell labelled `label`. */
function cellValue(root, label) {
  const cell = root.findAll("mp-cell").find((c) => c.children[0].textContent === label);
  assert.ok(cell, `a cell labelled ${label}`);
  return { text: cell.children[1].children[0].textContent, hidden: cell.hidden, extra: cell.className.includes("mp-extra") };
}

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

test("closed by default: zone bar and 3 s, weighted and average power; the rest only when opened", () => {
  const root = fakeEl("section");
  const panel = createMetricsPanel(root, { doc: fakeDoc, storage: fakeStorage() });
  panel.update(metricsModel({ snapshot: snapshotOf(Array(60).fill(200)), power: 210, ftp: 200, route: loop(), distance: 300 }));
  assert.equal(panel.isOpen, false);
  assert.equal(root.dataset.open, "false");
  assert.equal(root.find("mp-zone-name").textContent, "Z4");
  assert.equal(root.find("mp-zone-share").textContent, "105 % of FTP");
  assert.equal(root.find("mp-needle").style.left, "70.0%");
  for (const label of ["3 s", "Weighted", "Avg"]) assert.equal(cellValue(root, label).extra, false, `${label} shows closed`);
  assert.equal(cellValue(root, "3 s").text, "200");
  assert.equal(cellValue(root, "Weighted").text, "200");
  for (const label of ["Work", "Climbed", "Lap"]) assert.equal(cellValue(root, label).extra, true, `${label} only when opened`);
  assert.equal(cellValue(root, "Work").text, "12");
  assert.equal(cellValue(root, "Lap").text, "30 %");
  assert.equal(root.find("mp-toggle").getAttribute("aria-expanded"), "false");
});

test("the button and the I key open and close it, and it is remembered", () => {
  const storage = fakeStorage();
  const root = fakeEl("section");
  const changes = [];
  const panel = createMetricsPanel(root, { doc: fakeDoc, storage, onChange: (open) => changes.push(open) });
  const toggle = root.find("mp-toggle");
  assert.equal(toggle.find("mp-toggle-text").textContent, "More metrics");
  toggle.click();
  assert.equal(panel.isOpen, true);
  assert.equal(root.dataset.open, "true");
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  assert.equal(toggle.find("mp-toggle-text").textContent, "Fewer metrics");
  assert.equal(storage.data[METRICS_PANEL_KEY], "open");
  // The keyboard: I is bound to the panel.
  assert.equal(KEY_BINDINGS.KeyI, "toggleMetrics");
  const target = fakeEl();
  bindKeyboard(target, { toggleMetrics: () => panel.toggle() });
  // A new panel reads what was remembered.
  const again = createMetricsPanel(fakeEl("section"), { doc: fakeDoc, storage });
  assert.equal(again.isOpen, true);
  target.fire("keydown", { code: "KeyI", target: { tagName: "BODY" }, preventDefault() {} });
  assert.equal(panel.isOpen, false);
  assert.equal(storage.data[METRICS_PANEL_KEY], "closed");
  assert.deepEqual(changes, [false, true, false]);
  target.fire("keydown", { code: "KeyI", target: { tagName: "INPUT" }, preventDefault() {} });
  assert.equal(panel.isOpen, false, "not while typing");
});

test("storage that throws (private mode) leaves a working, closed panel", () => {
  const storage = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  const panel = createMetricsPanel(fakeEl("section"), { doc: fakeDoc, storage });
  assert.equal(panel.isOpen, false);
  panel.toggle();
  assert.equal(panel.isOpen, true);
});

test("no FTP: no zone; no maximum heart rate: no heart-rate zone; no weighted power before 30 s", () => {
  const root = fakeEl("section");
  const panel = createMetricsPanel(root, { doc: fakeDoc });
  panel.update(metricsModel({ snapshot: snapshotOf(Array(10).fill(150)), power: 150, ftp: 0, heartRate: 140 }));
  assert.equal(root.find("mp-zone-name").textContent, "–");
  assert.equal(cellValue(root, "Weighted").text, "–");
  assert.equal(cellValue(root, "HR zone").hidden, true);
  assert.equal(cellValue(root, "Lap").hidden, true, "no lap off a loop");
  panel.update(metricsModel({ snapshot: snapshotOf(Array(10).fill(150)), power: 150, ftp: 200, heartRate: 140, maxHeartRate: 190 }));
  assert.equal(cellValue(root, "HR zone").hidden, false);
  assert.equal(cellValue(root, "HR zone").text, "Z3");
});

test("inside a climb the panel shows its progress; outside it hides it", () => {
  const root = fakeEl("section");
  const panel = createMetricsPanel(root, { doc: fakeDoc });
  const snapshot = snapshotOf(Array(40).fill(220));
  panel.update(metricsModel({ snapshot, power: 220, ftp: 200, route: loop(), distance: 300 }));
  const row = root.find("mp-segment");
  assert.equal(row.hidden, false);
  assert.equal(row.children[0].textContent, "KOM · Wall");
  assert.equal(row.children[1].textContent, "200 m");
  assert.equal(row.find("mp-fill").style.width, "20.0%");
  panel.update(metricsModel({ snapshot, power: 220, ftp: 200, route: loop(), distance: 100 }));
  assert.equal(row.hidden, true);
});

test("in a workout: the block's target, what I ride in it and the time left", () => {
  const root = fakeEl("section");
  const panel = createMetricsPanel(root, { doc: fakeDoc });
  const interval = root.find("mp-interval");
  panel.update(metricsModel({ snapshot: snapshotOf(Array(40).fill(200)), power: 200, ftp: 200 }));
  assert.equal(interval.hidden, true, "no workout, no block");
  assert.equal(root.dataset.workout, "false");
  const metrics = new RideMetrics();
  Array(20).fill(150).forEach((power, i) => metrics.add({ t: T0 + i * 1000, power }));
  metrics.markInterval();
  Array(10).fill(240).forEach((power, i) => metrics.add({ t: T0 + (20 + i) * 1000, power }));
  panel.update(metricsModel({ snapshot: metrics.snapshot(), power: 240, ftp: 200, workout: { target: 240, remainingS: 83 } }));
  assert.equal(interval.hidden, false);
  assert.equal(root.dataset.workout, "true");
  const values = interval.findAll("mp-num").map((n) => n.textContent);
  assert.deepEqual(values, ["240", "240", "1:23"]);
  assert.equal(interval.dataset.state, "on");
  panel.update(metricsModel({ snapshot: metrics.snapshot(), power: 240, ftp: 200, workout: { target: 300, remainingS: 82 } }));
  assert.equal(interval.dataset.state, "off");
});

test("unchanged values are not written again", () => {
  const root = fakeEl("section");
  const panel = createMetricsPanel(root, { doc: fakeDoc });
  const model = metricsModel({ snapshot: snapshotOf(Array(40).fill(200)), power: 200, ftp: 200 });
  panel.update(model);
  const writes = root.all().reduce((sum, node) => sum + node.writes, 0);
  panel.update(model);
  assert.equal(root.all().reduce((sum, node) => sum + node.writes, 0), writes);
});

test("labels follow the language", () => {
  setLocale("pt");
  const root = fakeEl("section");
  createMetricsPanel(root, { doc: fakeDoc });
  assert.equal(root.find("mp-toggle-text").textContent, "Mais métricas");
  assert.ok(cellValue(root, "Média"));
  setLocale("de");
  const panel = createMetricsPanel(fakeEl("section"), { doc: fakeDoc });
  panel.relabel();
  assert.equal(panel.element.find("mp-toggle-text").textContent, "Mehr Werte");
});

test("climbing in feet with imperial units", () => {
  setUnits("imperial");
  const model = metricsModel({ snapshot: { ...snapshotOf([200]), climbedM: 100 }, power: 200, ftp: 200 });
  assert.equal(model.climbed, "328 ft");
});
