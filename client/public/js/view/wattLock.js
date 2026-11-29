/**
 * GOCARMO Ride: the «W Lock» control on the ride HUD.
 *
 * A shortcut to the manual ERG mode of Menu › Training, on the ride screen:
 * the toggle switches the TrainingControl between "sim" (the road decides)
 * and "erg" (the trainer holds the shown target); − and + move the target by
 * one ERG step (holding a button repeats). It keeps no state of its own: the
 * menu's ROAD/ERG buttons and this control both show `training.mode` and
 * `training.ergTarget`, so they cannot disagree.
 *
 * Hidden while a workout or the FTP ramp drives the target (the menu hides
 * its manual row then too); disabled, with the menu's reason, when the
 * trainer cannot hold a target power.
 */
import { t } from "../i18n/i18n.js";
import { ERG_LIMITS } from "../ride/trainingControl.js";

/** A press steps once; held this long, it starts repeating. */
export const HOLD_DELAY_MS = 400;
export const HOLD_REPEAT_MS = 90;

/**
 * What the control shows.
 * @param {{mode: string, ergTarget: number, canControl: boolean, workout: object | null}} training
 * @param {{testing?: boolean}} [options] testing: the FTP ramp test is running
 */
export function wattLockModel(training, { testing = false } = {}) {
  const available = Boolean(training.canControl);
  return {
    hidden: Boolean(training.workout) || testing,
    disabled: !available,
    on: available && training.mode === "erg",
    value: `${training.ergTarget} W`,
    atMin: training.ergTarget <= ERG_LIMITS.min,
    atMax: training.ergTarget >= ERG_LIMITS.max,
    reason: available ? "" : t("training.noHold"),
  };
}

/** Locks (ERG at the target) or unlocks (back to the road). False if the trainer can't. */
export function toggleWattLock(training) {
  return training.setMode(training.mode === "erg" ? "sim" : "erg");
}

/**
 * Pressing steps once at once; holding repeats until released. A click from
 * the keyboard (Enter or Space, `detail` 0) steps once.
 */
function holdToRepeat(button, step, { setTimeout, clearTimeout }) {
  let timer = null;
  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const again = () => {
    timer = step() ? setTimeout(again, HOLD_REPEAT_MS) : null;
  };
  button.addEventListener("pointerdown", (event) => {
    if (button.disabled || (event.button ?? 0) !== 0) return;
    stop();
    button.setPointerCapture?.(event.pointerId);
    if (step()) timer = setTimeout(again, HOLD_DELAY_MS);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) button.addEventListener(type, stop);
  button.addEventListener("click", (event) => {
    if (!event?.detail) step();
  });
  // A long press on a phone must not open the context menu or select the text.
  button.addEventListener("contextmenu", (event) => event.preventDefault());
}

/**
 * Wires the HUD control.
 * @param {{root: object, toggle: object, down: object, up: object, value: object}} elements
 * @param {{training: object, isTesting?: () => boolean, onToggle?: (ok: boolean) => void,
 *          setTimeout?: Function, clearTimeout?: Function}} options
 * @returns {{render: () => object}} render: call on every training change
 */
export function createWattLock(elements, { training, isTesting = () => false, onToggle = () => {}, setTimeout = globalThis.setTimeout, clearTimeout = globalThis.clearTimeout }) {
  const { root, toggle, down, up, value } = elements;
  toggle.addEventListener("click", () => onToggle(toggleWattLock(training)));
  const stepper = (direction) => () => {
    const before = training.ergTarget;
    training.stepErgTarget(direction);
    return training.ergTarget !== before;
  };
  holdToRepeat(down, stepper(-1), { setTimeout, clearTimeout });
  holdToRepeat(up, stepper(+1), { setTimeout, clearTimeout });

  function render() {
    const model = wattLockModel(training, { testing: isTesting() });
    root.hidden = model.hidden;
    root.dataset.on = String(model.on);
    root.dataset.disabled = String(model.disabled);
    toggle.setAttribute("aria-pressed", String(model.on));
    toggle.disabled = model.disabled;
    toggle.title = model.disabled ? model.reason : t("ride.wLockTitle");
    down.disabled = model.disabled || model.atMin;
    up.disabled = model.disabled || model.atMax;
    if (value.textContent !== model.value) value.textContent = model.value;
    return model;
  }
  return { render };
}
