import { navStep, pollGamepad, type NavDirection } from '../game/gamepad';

const FOCUSABLE = 'button:not(:disabled), a[href], input[type="range"]';

const KEY_DIRS: Record<string, NavDirection> = {
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
};

export interface MenuNavOptions {
  /** The menu that should receive directional input right now, or null if none is open. */
  getRoot: () => HTMLElement | null;
  onBack?: () => void;
  /** Return true if the press was used for something else (for example, a timed hit). */
  onConfirm?: () => boolean;
  signal: AbortSignal;
}

/** True once the player has used keys or a pad, so focus rings don't appear for mouse/touch players. */
let usingKeys = false;

/** Keyboard and gamepad navigation for any menu made of ordinary buttons. */
export function attachMenuNav(opts: MenuNavOptions): { focusFirst: () => void } {
  const items = (): HTMLElement[] => {
    const root = opts.getRoot();
    if (!root) return [];
    return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
  };

  const move = (dir: NavDirection): boolean => {
    const list = items();
    if (list.length === 0) return false;
    usingKeys = true;
    const cur = document.activeElement as HTMLElement | null;
    if (!cur || !list.includes(cur)) {
      list[0].focus();
      return true;
    }
    // Sliders use left/right themselves
    if (cur instanceof HTMLInputElement && (dir === 'left' || dir === 'right')) {
      cur.value = String(Number(cur.value) + (dir === 'left' ? -0.05 : 0.05));
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    const from = cur.getBoundingClientRect();
    const fx = from.left + from.width / 2;
    const fy = from.top + from.height / 2;
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - fx;
      const dy = r.top + r.height / 2 - fy;
      const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
      if (along < 4) continue;
      const across = Math.abs(dir === 'left' || dir === 'right' ? dy : dx);
      const score = along + across * 2;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    best?.focus();
    best?.scrollIntoView({ block: 'nearest' });
    return true;
  };

  window.addEventListener(
    'keydown',
    (e) => {
      const key = e.key.toLowerCase();
      if (key === 'escape' || key === 'backspace') {
        if (opts.getRoot()) opts.onBack?.();
        return;
      }
      const dir = KEY_DIRS[key];
      if (dir && move(dir)) e.preventDefault();
    },
    { signal: opts.signal },
  );
  window.addEventListener('pointerdown', () => (usingKeys = false), { signal: opts.signal });

  let raf = 0;
  const poll = (now: number) => {
    raf = requestAnimationFrame(poll);
    const root = opts.getRoot();
    if (!root && !opts.onConfirm) return;
    const pad = pollGamepad();
    const step = navStep(pad, now);
    if (step) move(step);
    if (pad.confirmPressed && !opts.onConfirm?.()) {
      usingKeys = true;
      const cur = document.activeElement as HTMLElement | null;
      if (cur && items().includes(cur)) cur.click();
      else items()[0]?.click();
    }
    if (pad.cancelPressed && root) opts.onBack?.();
  };
  raf = requestAnimationFrame(poll);
  opts.signal.addEventListener('abort', () => cancelAnimationFrame(raf));

  return {
    focusFirst: () => {
      if (usingKeys) items()[0]?.focus();
    },
  };
}
