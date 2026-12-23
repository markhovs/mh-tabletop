import { useReducedMotionSafe } from '@mh-tabletop/ui';
import { type CSSProperties, type Ref, useEffect, useRef } from 'react';

import { cellArt, rooms } from '../art';
import s from './bridge.module.css';
import { CrewCard } from './CrewCard';
import type { Places } from './layout';
import { runSky, type Sky } from './sky';

/** More would not be seen, as the planet is soft. */
const SHARPEST = 620;

/** The window is seen through a hole in the picture, a little smaller than what is behind it. */
const BEHIND = 1.06;

function Window({ size }: { size: number }) {
  const frame = useRef<HTMLDivElement>(null);
  const calm = useReducedMotionSafe();
  const pixels = Math.min(SHARPEST, Math.max(1, Math.round(size)));
  const sky = useRef<Sky>(null);
  const first = useRef(pixels);
  useEffect(() => {
    if (frame.current === null) return;
    const running = runSky(frame.current, first.current, calm);
    sky.current = running;
    return () => running.end();
  }, [calm]);
  useEffect(() => {
    first.current = pixels;
    sky.current?.resize(pixels);
  }, [pixels]);
  return <div ref={frame} className={s.sky} style={{ width: size, height: size }} />;
}

/** Where the cells of the bank lie, in parts of a card's width. */
const BANK = [
  [-0.25, 0.03],
  [0.21, -0.01],
  [0, -0.15],
  [-0.06, 0.15],
  [0.25, 0.2],
] as const;

/** The bridge: the planet in its window, the table, the deck and the bank. Nothing in it is to be read. */
export function Bridge({
  places: { room, window, deck, bank },
  card,
  dim,
  ref,
}: {
  places: Places;
  /** How wide your own cards are; what lies on the table goes by it. */
  card: number;
  /** Holograms are lit best when all else is not. */
  dim: boolean;
  /** What shakes in a blast. */
  ref: Ref<HTMLDivElement>;
}) {
  return (
    <div aria-hidden="true" className={s.bridge}>
      <div
        ref={ref}
        className={s.world}
        style={{ left: room.x, top: room.y, width: room.width, height: room.height }}
      >
        <div
          className={s.window}
          style={{ left: window.x - room.x, top: window.y - room.y }}
        >
          <Window size={window.size * BEHIND} />
        </div>
        <img src={rooms[room.picture]} alt="" draggable={false} className={s.picture} />
      </div>
      <div className={s.shade} />
      <div
        className={s.deck}
        style={{ left: deck.x, top: deck.y, '--w': `${card * 0.6}px` } as CSSProperties}
      >
        {[0, 1, 2, 3].map((i) => (
          <span key={i} style={{ translate: `0 ${-i * 2}px` }}>
            <CrewCard who={null} />
          </span>
        ))}
      </div>
      <div className={s.bank} style={{ left: bank.x, top: bank.y }}>
        {BANK.map(([x, y]) => (
          <img
            key={`${x}:${y}`}
            src={cellArt}
            alt=""
            draggable={false}
            style={{ width: card * 0.42, left: x * card, top: y * card }}
          />
        ))}
      </div>
      <div className={s.dim} style={{ opacity: dim ? 1 : 0 }} />
    </div>
  );
}
