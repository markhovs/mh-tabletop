import { useEffect } from 'react';

/** How much of the layout viewport the on-screen keyboard covers, in px. */
export function keyboardInset(
  layoutHeight: number,
  visual: { height: number; offsetTop: number },
): number {
  return Math.max(0, Math.round(layoutHeight - visual.height - visual.offsetTop));
}

/**
 * Keeps `--og-keyboard` on the page equal to the keyboard's height, so bottom
 * sheets can sit above it. Browsers that resize the page for the keyboard
 * (`interactive-widget=resizes-content`) leave it at 0.
 */
export function useKeyboardInset(): void {
  useEffect(() => {
    const visual = window.visualViewport;
    if (visual === null) return;
    const update = () =>
      document.documentElement.style.setProperty(
        '--og-keyboard',
        `${keyboardInset(window.innerHeight, visual)}px`,
      );
    update();
    visual.addEventListener('resize', update);
    visual.addEventListener('scroll', update);
    return () => {
      visual.removeEventListener('resize', update);
      visual.removeEventListener('scroll', update);
    };
  }, []);
}
