import { LazyMotion } from 'motion/react';
import type { ReactNode } from 'react';

const loadFeatures = () => import('./features').then((module) => module.default);

/**
 * Wrap the app in this once. Primitives use Motion's slim `m` components; the
 * animation code loads after first paint. `strict` throws if a full `motion`
 * component slips in and undoes the saving.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      {children}
    </LazyMotion>
  );
}
