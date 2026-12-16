import { LazyMotion, MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';

import { useReducedMotionSafe } from './motion';

const loadFeatures = () => import('./features').then((module) => module.default);

/**
 * Wrap the app in this once. Primitives use Motion's slim `m` components; the
 * animation code loads after first paint. `strict` throws if a full `motion`
 * component slips in and undoes the saving. For players who asked for less
 * motion, nothing moves or flies; it only fades.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  const calm = useReducedMotionSafe();
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion={calm ? 'always' : 'never'}>{children}</MotionConfig>
    </LazyMotion>
  );
}
