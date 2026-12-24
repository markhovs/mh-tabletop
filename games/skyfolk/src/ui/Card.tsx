import { cx } from '@mh-tabletop/ui';
import type { PointerEvent, ReactNode } from 'react';

import { CARDS } from '../content/words';
import type { CardKind } from '../types';
import { cardArt, frameArt } from './art';
import s from './card.module.css';

/** The card turns towards the mouse, as if you held it. */
function tilt(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse') return;
  const box = event.currentTarget.getBoundingClientRect();
  const at = (value: number) => String(Math.max(-1, Math.min(1, value * 2 - 1)));
  const { style } = event.currentTarget;
  style.setProperty('--x', at((event.clientX - box.left) / box.width));
  style.setProperty('--y', at((event.clientY - box.top) / box.height));
}
function rest({ currentTarget: { style } }: PointerEvent<HTMLElement>) {
  style.removeProperty('--x');
  style.removeProperty('--y');
}

/** A card in three layers: the sky behind its window, the frame, and the scene that rises out of it. */
export function Card({
  kind,
  text = CARDS[kind].text,
  sways = false,
  children,
}: {
  kind: CardKind;
  text?: string;
  /** It turns by itself. */
  sways?: boolean;
  children?: ReactNode;
}) {
  const { sky, scene } = cardArt(kind);
  return (
    <div className={s.card}>
      <div
        className={cx(s.tilt, sways && s.sways)}
        data-ambient
        onPointerMove={tilt}
        onPointerLeave={rest}
      >
        <span className={s.sky}>
          <img src={sky} alt="" />
        </span>
        <img src={frameArt} alt="" className={s.frame} />
        <img src={scene} alt="" className={s.scene} />
        <div className={s.words}>
          <b>{CARDS[kind].name}</b>
          <span>{text}</span>
        </div>
      </div>
      {children}
    </div>
  );
}
