import { cx, type StageInsets, type StageSize } from '@mh-tabletop/ui';
import { type ReactNode, useEffect, useId, useRef } from 'react';

import { SIDES, sideOf } from '../content/people';
import { buttons } from '../content/words';
import { Knob } from './Button';
import { shapeOf } from './layout';
import s from './panel.module.css';

/** Someone's colour, before their name. */
export const Dot = ({ players, id }: { players: readonly string[]; id: string }) => (
  <span className={s.dot} style={{ background: SIDES[sideOf(players, id)].colour }} />
);

/** On an upright phone a panel lies over your goods, which it shows itself, not over the island. */
const ABOVE_SEAT = 64;

/** A framed panel over the table; without `onClose` it asks for an answer. */
export function Panel({
  title,
  onClose,
  stage,
  insets,
  bare = false,
  children,
}: {
  title: ReactNode;
  onClose?: () => void;
  stage: StageSize;
  insets: StageInsets;
  /** No frame: what is in it has frames of its own. */
  bare?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const heading = useId();
  useEffect(() => {
    // Whoever opened it goes on from here; on their way out they are back where they were.
    const from = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => {
      if (from instanceof HTMLElement && from.isConnected)
        from.focus({ preventScroll: true });
    };
  }, []);
  const shape = shapeOf(stage);
  const bottom = { short: 6, slim: ABOVE_SEAT, large: insets.bottom + 6 }[shape];
  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-labelledby={heading}
      data-place="panel"
      className={cx(s.panel, s[shape], bare && s.bare)}
      style={{
        bottom,
        maxHeight: stage.height - bottom - (shape === 'large' ? insets.top : 8) - 6,
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || onClose === undefined) return;
        event.stopPropagation();
        onClose();
      }}
    >
      <h2 id={heading}>{title}</h2>
      {onClose === undefined ? null : (
        <Knob aria-label={buttons.close} className={s.close} onClick={onClose}>
          ×
        </Knob>
      )}
      {children}
    </section>
  );
}

export const Row = ({ children }: { children: ReactNode }) => (
  <div className={s.row}>{children}</div>
);
