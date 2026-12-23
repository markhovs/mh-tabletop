import type { PlayerId } from '@mh-tabletop/platform';
import type { StageSize } from '@mh-tabletop/ui';
import { useState } from 'react';

import { cards } from '../content/cards';
import { words } from '../content/table';
import { kindOf } from '../deck';
import type { CardId, LogWhat, ShootoutView } from '../types';
import { CardFace } from './CardFace';
import closeup from './closeup.module.css';
import s from './discards.module.css';
import type { Box } from './layout';
import { history } from './log';

/** The top of the discard pile: a tap opens what was played, and the mouse reads the card. */
export function Discards({
  card,
  place,
  stage,
  onRead,
}: {
  card: CardId;
  place: Box;
  stage: StageSize;
  onRead(): void;
}) {
  const [pointed, setPointed] = useState(false);
  const { name, text } = cards[kindOf(card)];
  return (
    <>
      <button
        type="button"
        aria-label={words.readPlayed}
        className={s.pile}
        onClick={() => {
          setPointed(false);
          onRead();
        }}
        onPointerEnter={(event) => setPointed(event.pointerType === 'mouse')}
        onPointerLeave={() => setPointed(false)}
      >
        <CardFace card={card} />
      </button>
      <span className="sr-only">{name}</span>
      {pointed ? (
        <p data-note aria-hidden="true" className={s.note} style={beside(place, stage)}>
          <b>{name}.</b> {text}
        </p>
      ) : null}
    </>
  );
}

const NOTE = 250;
const GAP = 8;

/** Where a note about a pile goes, seen from the pile: on the side with the most room. */
function beside({ x, y, width, height }: Box, stage: StageSize) {
  const middle = x + (width - NOTE) / 2;
  const left = Math.max(GAP, Math.min(stage.width - NOTE - GAP, middle)) - x;
  const above = y > stage.height - y - height;
  return { left, width: NOTE, [above ? 'bottom' : 'top']: height + GAP };
}

/** Playing or using a card, rather than answering one or getting rid of it. */
const PLAYED: ReadonlySet<LogWhat> = new Set(['plays', 'uses']);
/** How many of the cards played before the top one can be read. */
const EARLIER = 5;

/** The top card of the discard pile, and the last cards played before it: whose they were, and what they do. */
export function LastPlayed({
  view,
  top,
  nameOf,
}: {
  view: ShootoutView;
  top: CardId;
  nameOf(id: PlayerId): string;
}) {
  const told = new Map(history(view, nameOf).map(({ id, text }) => [id, text]));
  const latest = view.log.findLast(({ card }) => card === top);
  const earlier = view.log
    .filter((entry) => PLAYED.has(entry.what) && entry !== latest)
    .slice(-EARLIER)
    .toReversed();
  const lines = [
    { key: 'top', card: top, entry: latest },
    ...earlier.map((entry) => ({ key: String(entry.id), card: entry.card, entry })),
  ];
  return (
    <div className={closeup.page}>
      <ul className={closeup.cards}>
        {lines.map(({ key, card, entry }) =>
          card === undefined ? null : (
            <li key={key}>
              <span className={closeup.card}>
                <CardFace card={card} />
              </span>
              <div>
                {entry === undefined ? null : (
                  <p className={s.who}>
                    {nameOf(entry.player)} {told.get(String(entry.id))}
                  </p>
                )}
                <p>
                  <b>{cards[kindOf(card)].name}.</b> {cards[kindOf(card)].text}
                </p>
              </div>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
