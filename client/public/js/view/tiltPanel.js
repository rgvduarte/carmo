/**
 * GOCARMO Ride: the «Physical tilt» settings of a bike that leans to the
 * road, on the start screen (with «Test tilt») and in the ride menu.
 *
 * `tiltView` works out what to show from the trainer and the controller;
 * `renderTiltPanel` puts it into a panel found by its id prefix. Both
 * panels are written in index.html; this only fills them in.
 */

import { t } from "../i18n/i18n.js";
import { formatGrade } from "../util/format.js";

/** The bike's tilt for display: "+3,0 %" / "−2,5 %" / "0,0 %". */
export function formatTilt(value) {
  if (!Number.isFinite(value)) return "–";
  const sign = value > 0.04 ? "+" : "";
  // A no-break space: the sign, number and % stay on one line.
  return `${sign}${formatGrade(Math.abs(value) < 0.05 ? 0 : value)}\u00a0%`;
}

/**
 * @param {{trainer?: {canTilt?: boolean, tilt?: object} | null, control?: {enabled: boolean, current: number, target: number, sent: number | null} | null,
 *   profile: {physicalTilt?: boolean, tiltMax?: number}, riding?: boolean, testing?: boolean}} input
 */
export function tiltView({ trainer, control, profile, riding = false, testing = false }) {
  const tilt = trainer?.tilt ?? null;
  const can = Boolean(trainer?.canTilt);
  // Not granted by the browser: shown, so the rider learns how to allow it.
  const blocked = Boolean(tilt) && tilt.permission === false;
  const visible = can || blocked;
  const on = can && Boolean(profile.physicalTilt);
  let note = "";
  if (blocked) note = t("tilt.permission");
  else if (can && tilt.mode === "locked") note = t("tilt.locked");
  // What the bike reports, else what was last sent to it.
  const reported = Number.isFinite(tilt?.current) ? tilt.current : null;
  const now = reported ?? control?.sent ?? null;
  return {
    visible,
    on,
    toggleDisabled: !can,
    note,
    now: formatTilt(now ?? 0),
    // Where it is headed, while that is somewhere else.
    heading: control && on && Number.isFinite(control.target) && Math.abs(control.target - (now ?? 0)) >= 0.05 ? formatTilt(control.target) : "",
    levelDisabled: !can,
    testDisabled: !can || riding || testing,
  };
}

/**
 * Fills the panel with id prefix `prefix` (e.g. "tilt", "ride-tilt").
 * @param {(id: string) => HTMLElement | null} $ looks an element up by id
 */
export function renderTiltPanel($, prefix, view) {
  const panel = $(`${prefix}-panel`);
  if (!panel) return;
  panel.hidden = !view.visible;
  const toggle = $(`${prefix}-enabled`);
  if (toggle) {
    toggle.checked = view.on;
    toggle.disabled = view.toggleDisabled;
  }
  const now = $(`${prefix}-now`);
  if (now) now.textContent = view.now;
  const heading = $(`${prefix}-heading`);
  if (heading) heading.textContent = view.heading ? t("tilt.heading", { value: view.heading }) : "";
  const note = $(`${prefix}-note`);
  if (note) {
    note.textContent = view.note;
    note.hidden = !view.note;
  }
  const level = $(`${prefix}-level`);
  if (level) level.disabled = view.levelDisabled;
  const test = $(`${prefix}-test-start`);
  if (test) test.disabled = view.testDisabled;
}

/** The test's question for each step, and its two answers. */
export const TEST_STEPS = Object.freeze({
  level: { text: "tilt.test.level", yes: "tilt.test.continue", no: "tilt.test.stop" },
  climb: { text: "tilt.test.climb", yes: "tilt.test.continue", no: "tilt.test.stop" },
  back: { text: "tilt.test.back", yes: "tilt.test.moved", no: "tilt.test.notMoved" },
});

/**
 * Asks one step of the test in the panel: resolves true for the first
 * answer, false for the second.
 * @param {(id: string) => HTMLElement | null} $
 */
export function askInPanel($, step) {
  const box = $("tilt-test-ask");
  const text = $("tilt-test-question");
  const yes = $("tilt-test-yes");
  const no = $("tilt-test-no");
  const labels = TEST_STEPS[step];
  text.textContent = t(labels.text);
  yes.textContent = t(labels.yes);
  no.textContent = t(labels.no);
  box.hidden = false;
  yes.focus?.();
  return new Promise((resolve) => {
    const done = (answer) => {
      yes.onclick = null;
      no.onclick = null;
      box.hidden = true;
      resolve(answer);
    };
    yes.onclick = () => done(true);
    no.onclick = () => done(false);
  });
}
