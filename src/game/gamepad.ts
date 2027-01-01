/**
 * Lightweight Gamepad API reader for desktop controller support.
 * Maps left stick / D-pad to movement axes and A/Cross to interact/confirm.
 */
export interface GamepadSnapshot {
  x: number;
  y: number;
  confirmPressed: boolean;
  cancelPressed: boolean;
}

let lastConfirm = false;
let lastCancel = false;

export function pollGamepad(): GamepadSnapshot {
  const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
  const gp = pads.find((p) => p && p.connected);
  if (!gp) {
    lastConfirm = false;
    lastCancel = false;
    return { x: 0, y: 0, confirmPressed: false, cancelPressed: false };
  }

  let x = gp.axes[0] ?? 0;
  let y = gp.axes[1] ?? 0;
  if (Math.abs(x) < 0.2) x = 0;
  if (Math.abs(y) < 0.2) y = 0;

  if (gp.buttons[14]?.pressed) x = -1;
  if (gp.buttons[15]?.pressed) x = 1;
  if (gp.buttons[12]?.pressed) y = -1;
  if (gp.buttons[13]?.pressed) y = 1;

  const confirmNow = Boolean(gp.buttons[0]?.pressed);
  const cancelNow = Boolean(gp.buttons[1]?.pressed);
  const confirmPressed = confirmNow && !lastConfirm;
  const cancelPressed = cancelNow && !lastCancel;
  lastConfirm = confirmNow;
  lastCancel = cancelNow;

  return { x, y, confirmPressed, cancelPressed };
}

export type NavDirection = 'up' | 'down' | 'left' | 'right';

let navHeld: NavDirection | null = null;
let navRepeatAt = 0;

/** Turns the stick / D-pad into discrete menu steps with hold-to-repeat. */
export function navStep(snap: GamepadSnapshot, now: number): NavDirection | null {
  const dir: NavDirection | null =
    Math.max(Math.abs(snap.x), Math.abs(snap.y)) < 0.5
      ? null
      : Math.abs(snap.x) > Math.abs(snap.y)
        ? snap.x < 0 ? 'left' : 'right'
        : snap.y < 0 ? 'up' : 'down';
  if (dir !== navHeld) {
    navHeld = dir;
    navRepeatAt = now + 380;
    return dir;
  }
  if (dir && now >= navRepeatAt) {
    navRepeatAt = now + 130;
    return dir;
  }
  return null;
}
