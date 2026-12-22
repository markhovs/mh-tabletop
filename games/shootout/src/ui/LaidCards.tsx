import { useReducedMotionSafe } from '@mh-tabletop/ui';
import { type PointerEvent, useRef, useState } from 'react';

import { cards } from '../content/cards';
import { words } from '../content/table';
import { kindOf } from '../deck';
import type { CardId } from '../types';
import { CardFace } from './CardFace';
import { cx } from './cx';
import { Hourglass } from './Drawn';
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
  settling = new Set(),
  tied = false,
  pick,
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
  /** Those that can't be used before their player's next turn. */
  settling?: ReadonlySet<CardId>;
  /** They do nothing now: a rope lies over them. */
  tied?: boolean;
  /** For your own: the cards that can be picked up, the one that is, and what a tap does. */
  pick?: {
    cards: ReadonlySet<CardId>;
    /** Of those, the ones that can be used right now. */
    ready: ReadonlySet<CardId>;
    up: CardId | null;
    onTap(card: CardId): void;
  };
}) {
  const calm = useReducedMotionSafe();
  // Where along the stage someone points, while they look through the cards.
  const [at, setAt] = useState<number | null>(null);
  // Where the pointer went down, to tell a tap from a slide.
  const down = useRef<number | null>(null);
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
  /** The card nearest to where the row was tapped, of those that can be picked up. */
  const tapped = (clientX: number, left: number) => {
    const x = box.x + clientX - left;
    const nearest = laid
      .map((card, i) => ({ card, at: Math.abs((shown[i]?.x ?? 0) - x) }))
      .filter(({ card }) => pick?.cards.has(card) === true)
      .toSorted((a, b) => a.at - b.at)[0];
    return nearest !== undefined && nearest.at <= width ? nearest.card : null;
  };
  const first = still[0] ?? 0;
  const span = (still.at(-1) ?? 0) - first + width;
  return (
    <ul
      aria-label={label}
      data-laid={player}
      className={cx(s.row, tied && s.tied)}
      data-open={at !== null || undefined}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
      onPointerDown={(event) => {
        down.current = event.clientX;
        point(event);
      }}
      onPointerMove={(event) => {
        if (event.pointerType === 'mouse' || at !== null) point(event);
      }}
      // A finger keeps hold of the row it started on until it is lifted.
      onPointerUp={(event) => {
        // Where the pointer barely moved, it was a tap on a card.
        const from = down.current;
        down.current = null;
        if (pick !== undefined && from !== null && Math.abs(event.clientX - from) < 8) {
          const { left } = event.currentTarget.getBoundingClientRect();
          const card = tapped(event.clientX, left);
          if (card !== null) pick.onTap(card);
        }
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
            className={cx(
              s.card,
              pick?.ready.has(card) === true && s.ready,
              pick?.up === card && s.up,
            )}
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
            {pick?.cards.has(card) === true ? (
              // The row itself is felt by the pointer: this is for the keyboard.
              <button type="button" className="sr-only" onClick={() => pick.onTap(card)}>
                {words.pickUp(cards[kindOf(card)].name)}
              </button>
            ) : (
              <span className="sr-only">{cards[kindOf(card)].name}</span>
            )}
            {settling.has(card) ? (
              <span className={s.wait} role="img" aria-label={words.settling}>
                <Hourglass />
              </span>
            ) : null}
            <CardFace card={card} size={popped ? 'hand' : 'laid'} />
          </li>
        );
      })}
      {tied ? (
        <li
          aria-hidden="true"
          data-rope
          className={s.rope}
          style={{ left: first - width / 2 - box.x - 3, width: span + 6 }}
        />
      ) : null}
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
