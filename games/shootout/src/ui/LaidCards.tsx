import { useReducedMotionSafe } from '@mh-tabletop/ui';
import { type PointerEvent, useState } from 'react';

import { cards } from '../content/cards';
import { kindOf } from '../deck';
import type { CardId } from '../types';
import { CardFace } from './CardFace';
import { fan, row } from './fan';
import s from './laid.module.css';
import { type Box, CARD_RATIO } from './layout';

/**
 * The cards in front of someone. They overlap where room is short: move the
 * mouse along them, or slide a finger, to spread them and look at each.
 */
export function LaidCards({
  label,
  player,
  laid,
  arriving,
  box,
  width,
  stageWidth,
}: {
  label: string;
  /** Whose they are: what is dropped here is dropped on them. */
  player: string;
  laid: readonly CardId[];
  /** Those still on their way here: their place is kept free. */
  arriving: ReadonlySet<CardId>;
  /** Their place on the stage. */
  box: Box;
  /** How wide a card is. */
  width: number;
  stageWidth: number;
}) {
  const calm = useReducedMotionSafe();
  // Where along the stage someone points, while they look through the cards.
  const [at, setAt] = useState<number | null>(null);
  const cardsHere = { count: laid.length, width, place: box };
  const still = row(cardsHere);
  const shown =
    at === null
      ? still.map((x) => ({ x, scale: 1 }))
      : fan({ ...cardsHere, at, bounds: { left: 4, right: stageWidth - 4 } });
  const largest = Math.max(...shown.map(({ scale }) => scale));
  const point = (event: PointerEvent<HTMLElement>) => {
    const { left } = event.currentTarget.getBoundingClientRect();
    setAt(box.x + event.clientX - left);
  };
  if (laid.length === 0) return null;
  const first = still[0] ?? 0;
  const span = (still.at(-1) ?? 0) - first + width;
  return (
    <ul
      aria-label={label}
      data-laid={player}
      className={s.row}
      data-open={at !== null || undefined}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
      onPointerDown={point}
      onPointerMove={(event) => {
        if (event.pointerType === 'mouse' || at !== null) point(event);
      }}
      // A finger keeps hold of the row it started on until it is lifted.
      onPointerUp={(event) => {
        if (event.pointerType !== 'mouse') setAt(null);
      }}
      onPointerCancel={() => setAt(null)}
      onPointerLeave={() => setAt(null)}
    >
      {laid.map((card, i) => {
        const { x, scale } = shown[i] ?? { x: 0, scale: 1 };
        const popped = at !== null && scale === largest;
        return (
          <li
            key={card}
            data-card={card}
            className={s.card}
            style={{
              opacity: arriving.has(card) ? 0 : undefined,
              left: (still[i] ?? 0) - width / 2 - box.x,
              width,
              height: width * CARD_RATIO,
              zIndex: at === null ? undefined : Math.round(scale * 100),
              transform: `translateX(${x - (still[i] ?? 0)}px) scale(${scale})`,
              transitionDuration: calm ? '0s' : undefined,
            }}
          >
            <span className="sr-only">{cards[kindOf(card)].name}</span>
            <CardFace card={card} size={popped ? 'hand' : 'laid'} />
          </li>
        );
      })}
      {/* What is felt stays where the cards lie, however far they spread. */}
      <li
        aria-hidden="true"
        data-player={player}
        className={s.feel}
        style={{ left: first - width / 2 - box.x, width: span }}
      />
    </ul>
  );
}
