/**
 * Floating thumb-stick: it appears wherever the thumb lands inside `zone`.
 * Reports each axis as -1..1, and 0,0 on release.
 */
export function attachTouchStick(
  zone: HTMLElement,
  stick: HTMLElement,
  nub: HTMLElement,
  onMove: (x: number, y: number) => void,
): void {
  const RADIUS = 46;
  const DEAD = 0.16;
  let pointer: number | null = null;
  let ox = 0;
  let oy = 0;

  const release = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    stick.classList.remove('held');
    stick.style.transform = '';
    nub.style.transform = '';
    onMove(0, 0);
  };

  zone.addEventListener('pointerdown', (e) => {
    if (pointer !== null) return;
    e.preventDefault();
    pointer = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    ox = e.clientX;
    oy = e.clientY;
    stick.style.transform = '';
    const r = stick.getBoundingClientRect();
    stick.style.transform = `translate(${ox - r.left - r.width / 2}px, ${oy - r.top - r.height / 2}px)`;
    stick.classList.add('held');
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return;
    let x = (e.clientX - ox) / RADIUS;
    let y = (e.clientY - oy) / RADIUS;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    nub.style.transform = `translate(${x * RADIUS}px, ${y * RADIUS}px)`;
    if (len < DEAD) onMove(0, 0);
    else onMove(x, y);
  });
  zone.addEventListener('pointerup', release);
  zone.addEventListener('pointercancel', release);
}
