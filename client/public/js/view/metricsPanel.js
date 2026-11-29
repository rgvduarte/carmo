/**
 * GOCARMO Ride: the in-ride metrics panel.
 *
 * It adds to the HUD what the HUD does not show (power now, W/kg, the zone
 * name, speed, cadence, heart rate, grade, distance and time stay where they
 * are): the power zone on a bar, 3 s, average and weighted power, and,
 * opened with "More metrics" (key I), work in kJ, climbing, the lap and the
 * climb or sprint I am in, the heart-rate zone when the maximum heart rate is
 * known, and in a workout the block's target against what I ride and the time
 * left in it.
 *
 * `metricsModel` is pure (numbers to texts); `createMetricsPanel` builds the
 * DOM once and only writes texts and styles that changed, at most four times a second.
 */
import { t } from "../i18n/i18n.js";
import { formatDuration, formatElevation, formatLength, formatNumber } from "../util/format.js";
import { heartZone, lapProgress, segmentProgress, zoneBar, zoneSegments } from "../ride/rideMetrics.js";

/** Where the open/closed state is remembered. */
export const METRICS_PANEL_KEY = "gocarmo.metricsPanel";

const DASH = "–";
const watts = (value) => (Number.isFinite(value) ? String(Math.round(value)) : DASH);
const percent = (fraction) => `${Math.round(fraction * 100)} %`;

/**
 * The texts of the panel.
 * @param {{snapshot: object, power: ?number, ftp: ?number, heartRate?: ?number, maxHeartRate?: ?number,
 *          route?: object, distance?: ?number, workout?: {target: ?number, remainingS: ?number} | null}} input
 */
export function metricsModel({ snapshot, power, ftp, heartRate = null, maxHeartRate = null, route = null, distance = null, workout = null }) {
  const bar = zoneBar(power ?? 0, ftp);
  const lap = lapProgress(route, distance);
  const segment = segmentProgress(route, distance);
  const hrZone = heartZone(heartRate, maxHeartRate);
  return {
    zone: bar.zone ? `Z${bar.zone}` : DASH,
    zoneNumber: bar.zone,
    ftpShare: bar.fraction === null ? "" : t("metrics.ofFtp", { percent: percent(bar.fraction) }),
    position: bar.position,
    power3s: watts(snapshot.power3s),
    avgPower: watts(snapshot.avgPower),
    weightedPower: watts(snapshot.weightedPower),
    kJ: formatNumber(snapshot.kJ ?? 0, 0),
    climbed: formatElevation(snapshot.climbedM ?? 0),
    heartZone: hrZone ? `Z${hrZone}` : null,
    lap: lap === null ? null : percent(lap),
    lapFraction: lap,
    segment: segment
      ? {
          label: segment.name ? `${t(segment.type === "climb" ? "marker.kom" : "marker.sprint")} · ${segment.name}` : t(segment.type === "climb" ? "marker.kom" : "marker.sprint"),
          left: formatLength(segment.leftM),
          fraction: segment.fraction,
        }
      : null,
    interval: workout
      ? {
          target: watts(workout.target),
          actual: watts(snapshot.intervalAvgPower),
          left: Number.isFinite(workout.remainingS) ? formatDuration(workout.remainingS) : DASH,
          // The block's average on target within 5 % (at least 10 W), as the training layout's colours.
          state: !Number.isFinite(workout.target) || !Number.isFinite(snapshot.intervalAvgPower) ? "" : Math.abs(snapshot.intervalAvgPower - workout.target) <= Math.max(10, workout.target * 0.05) ? "on" : "off",
        }
      : null,
  };
}

/** The cells: key, label key, unit, and whether only the open panel shows it. */
const CELLS = [
  ["power3s", "metrics.power3s", "W", false],
  ["weightedPower", "metrics.weighted", "W", false],
  ["avgPower", "metrics.avg", "W", false],
  ["kJ", "metrics.work", "kJ", true],
  ["climbed", "metrics.climbed", "", true],
  ["heartZone", "metrics.heartZone", "", true],
  ["lap", "metrics.lap", "", true],
];

/**
 * Builds the panel into `root` (an empty element) and returns its controls.
 * @param {HTMLElement} root
 * @param {{doc?: Document, storage?: Storage | null, onChange?: (open: boolean) => void}} [options]
 */
export function createMetricsPanel(root, { doc = globalThis.document, storage = null, onChange = () => {} } = {}) {
  const make = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const texts = new Map();
  const write = (node, key, value) => {
    if (texts.get(key) === value) return;
    texts.set(key, value);
    node.textContent = value;
  };
  const show = (node, visible) => {
    if (node.hidden === !visible) return;
    node.hidden = !visible;
  };

  // Zone: name, share of FTP, the bar with a needle.
  const zoneRow = make("div", "mp-zone");
  const zoneName = make("strong", "mp-zone-name", DASH);
  const zoneShare = make("span", "mp-zone-share", "");
  const zoneLabel = make("span", "mp-label", t("metrics.zone"));
  zoneRow.append(zoneLabel, zoneName, zoneShare);
  const bar = make("div", "mp-zonebar");
  bar.setAttribute("aria-hidden", "true");
  for (const segment of zoneSegments()) {
    const piece = make("span", `mp-seg z${segment.zone}`);
    piece.style.left = `${(segment.from * 100).toFixed(2)}%`;
    piece.style.width = `${((segment.to - segment.from) * 100).toFixed(2)}%`;
    bar.append(piece);
  }
  const needle = make("i", "mp-needle");
  bar.append(needle);

  // Number cells.
  const grid = make("dl", "mp-grid");
  const cells = new Map();
  for (const [key, label, unit, extra] of CELLS) {
    const cell = make("div", extra ? "mp-cell mp-extra" : "mp-cell");
    const term = make("dt", "mp-label", t(label));
    const value = make("dd", "mp-value");
    const number = make("span", "mp-num", DASH);
    value.append(number);
    if (unit) value.append(make("small", "mp-unit", unit));
    cell.append(term, value);
    grid.append(cell);
    cells.set(key, { cell, number, term, label });
  }

  // The climb or sprint I am in.
  const segmentRow = make("div", "mp-segment mp-extra");
  const segmentLabel = make("span", "mp-label", "");
  const segmentLeft = make("span", "mp-segment-left", "");
  const segmentTrack = make("div", "mp-track");
  const segmentFill = make("span", "mp-fill");
  segmentTrack.append(segmentFill);
  segmentRow.append(segmentLabel, segmentLeft, segmentTrack);
  segmentRow.hidden = true;

  // A workout's block: target, what I ride in it, time left.
  const interval = make("dl", "mp-interval mp-extra");
  const intervalCells = {};
  for (const [key, label] of [["target", "metrics.target"], ["actual", "metrics.blockAvg"], ["left", "metrics.blockLeft"]]) {
    const cell = make("div", "mp-cell");
    const term = make("dt", "mp-label", t(label));
    const number = make("span", "mp-num", DASH);
    const value = make("dd", "mp-value");
    value.append(number);
    if (key !== "left") value.append(make("small", "mp-unit", "W"));
    cell.append(term, value);
    interval.append(cell);
    intervalCells[key] = { number, term, label };
  }
  interval.hidden = true;

  const toggle = make("button", "mp-toggle");
  toggle.type = "button";
  toggle.id = "metrics-toggle";
  toggle.setAttribute("aria-expanded", "false");
  const toggleText = make("span", "mp-toggle-text", t("metrics.more"));
  const key = make("kbd", "mp-key", "I");
  toggle.append(toggleText, key);

  root.replaceChildren(zoneRow, bar, grid, segmentRow, interval, toggle);

  let open = false;
  const read = () => {
    try {
      return storage?.getItem(METRICS_PANEL_KEY) === "open";
    } catch {
      return false;
    }
  };
  const setOpen = (value, { remember = true } = {}) => {
    open = Boolean(value);
    root.dataset.open = String(open);
    toggle.setAttribute("aria-expanded", String(open));
    toggleText.textContent = t(open ? "metrics.less" : "metrics.more");
    toggle.title = t(open ? "metrics.lessTitle" : "metrics.moreTitle");
    if (remember) {
      try {
        storage?.setItem(METRICS_PANEL_KEY, open ? "open" : "closed");
      } catch {
        // Private mode: the panel still works, it is just not remembered.
      }
    }
    onChange(open);
  };
  toggle.addEventListener("click", () => setOpen(!open));
  setOpen(read(), { remember: false });

  return {
    element: root,
    get isOpen() {
      return open;
    },
    setOpen,
    toggle: () => setOpen(!open),
    /** Writes a `metricsModel` into the panel. */
    update(model) {
      write(zoneName, "zone", model.zone);
      write(zoneShare, "share", model.ftpShare);
      if (texts.get("zoneClass") !== model.zoneNumber) {
        texts.set("zoneClass", model.zoneNumber);
        root.dataset.zone = String(model.zoneNumber);
      }
      const left = `${(model.position * 100).toFixed(1)}%`;
      if (texts.get("needle") !== left) {
        texts.set("needle", left);
        needle.style.left = left;
      }
      for (const [name, { cell, number }] of cells) {
        const value = model[name];
        show(cell, value !== null && value !== undefined);
        if (value !== null && value !== undefined) write(number, name, value);
      }
      show(segmentRow, Boolean(model.segment));
      if (model.segment) {
        write(segmentLabel, "segLabel", model.segment.label);
        write(segmentLeft, "segLeft", model.segment.left);
        const width = `${(model.segment.fraction * 100).toFixed(1)}%`;
        if (texts.get("segFill") !== width) {
          texts.set("segFill", width);
          segmentFill.style.width = width;
        }
      }
      show(interval, Boolean(model.interval));
      root.dataset.workout = String(Boolean(model.interval));
      if (model.interval) {
        for (const name of ["target", "actual", "left"]) write(intervalCells[name].number, `int-${name}`, model.interval[name]);
        if (texts.get("intState") !== model.interval.state) {
          texts.set("intState", model.interval.state);
          interval.dataset.state = model.interval.state;
        }
      }
    },
    /** Re-reads the labels after a language change. */
    relabel() {
      zoneLabel.textContent = t("metrics.zone");
      for (const { term, label } of cells.values()) term.textContent = t(label);
      for (const { term, label } of Object.values(intervalCells)) term.textContent = t(label);
      texts.clear();
      setOpen(open, { remember: false });
    },
  };
}
