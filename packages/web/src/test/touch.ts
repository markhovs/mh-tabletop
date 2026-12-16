import { cdp } from 'vitest/browser';

/**
 * Drags a real finger from the centre of `el` by `dx`, `dy` (CSS pixels), and
 * tells whether the browser took the touch for itself, to pan or bounce the page.
 */
export async function browserPans(el: Element, dx: number, dy: number): Promise<boolean> {
  // Touches are placed on the whole browser page; tests run in a frame on it.
  const frame = window.frameElement?.getBoundingClientRect() ?? new DOMRect();
  const scale = frame.width === 0 ? 1 : frame.width / window.innerWidth;
  const box = el.getBoundingClientRect();
  const at = (step: number) => ({
    x: frame.left + (box.left + box.width / 2 + (dx * step) / 8) * scale,
    y: frame.top + (box.top + box.height / 2 + (dy * step) / 8) * scale,
  });
  const seen = { touched: false, cancelled: false };
  const down = () => {
    seen.touched = true;
  };
  const cancel = () => {
    seen.cancelled = true;
  };
  window.addEventListener('pointerdown', down, true);
  window.addEventListener('pointercancel', cancel, true);
  try {
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', step?: number) =>
      cdp().send('Input.dispatchTouchEvent', {
        type,
        touchPoints: step === undefined ? [] : [at(step)],
      });
    await touch('touchStart', 0);
    for (let step = 1; step <= 8; step++) await touch('touchMove', step);
    await touch('touchEnd');
    await new Promise((done) => setTimeout(done, 50));
  } finally {
    window.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointercancel', cancel, true);
  }
  if (!seen.touched) throw new Error('the finger never reached the page');
  return seen.cancelled;
}
