import type { TableProps } from '@mh-tabletop/ui';

import { back, room as saloon } from '../art';
import { cards } from '../content/cards';
import { words } from '../content/table';
import { kindOf } from '../deck';
import type { CardId, Intent, ShootoutView } from '../types';
import { CardFace } from './CardFace';
import { arrange, type Box, CARD_RATIO } from './layout';
import s from './table.module.css';

const at = ({ x, y, width, height }: Box) => ({ left: x, top: y, width, height });

/** The cards in front of someone, side by side, overlapping once they don't fit. */
function LaidCards({
  label,
  laid,
  box,
  width,
}: {
  label: string;
  laid: readonly CardId[];
  box: Box;
  width: number;
}) {
  if (laid.length === 0) return null;
  const gaps = laid.length - 1;
  const pitch = gaps === 0 ? 0 : Math.min(width * 1.1, (box.width - width) / gaps);
  const start = (box.width - width - pitch * gaps) / 2;
  return (
    <ul aria-label={label} className={s.spot} style={at(box)}>
      {laid.map((card, i) => (
        <li
          key={card}
          className={s.card}
          style={{ left: start + pitch * i, width, height: width * CARD_RATIO }}
        >
          <span className="sr-only">{cards[kindOf(card)].name}</span>
          <CardFace card={card} size="laid" />
        </li>
      ))}
    </ul>
  );
}

/** The saloon, with the piles in the middle and everyone's cards in front of them. */
export function Table({
  view,
  room,
  you,
  stage,
  insets,
}: TableProps<ShootoutView, Intent>) {
  // Everyone in turn order from the player after you, as the frame seats them.
  const mine = room.seats.findIndex((seat) => seat.id === room.you);
  const others = [
    ...room.seats.slice(mine + 1),
    ...room.seats.slice(0, Math.max(0, mine)),
  ];
  const places = arrange(others.length, stage, insets);
  const { discard } = view;
  return (
    <div className="absolute inset-0">
      <img
        src={stage.width > stage.height ? saloon.wide : saloon.tall}
        alt=""
        draggable={false}
        className={s.saloon}
      />
      <section aria-label={words.deck} className={s.spot} style={at(places.deck)}>
        <div className={`${s.deck} size-full`}>
          <img src={back} alt="" draggable={false} className={s.back} />
        </div>
        <span
          className={s.left}
          style={{ fontSize: Math.max(11, places.pile * 0.2) }}
          role="img"
          aria-label={words.cardsLeft(view.deckCount)}
        >
          {view.deckCount}
        </span>
      </section>
      <section
        aria-label={words.discardPile}
        className={s.spot}
        style={at(places.discard)}
      >
        {discard === null ? (
          <div className={s.empty}>
            <span className="sr-only">{words.nothingDiscarded}</span>
          </div>
        ) : (
          <div className={`${s.card} size-full`}>
            <span className="sr-only">{cards[kindOf(discard)].name}</span>
            <CardFace card={discard} />
          </div>
        )}
      </section>
      {others.map((seat, i) => {
        const box = places.laid[i];
        const person = view.people[seat.id];
        return box === undefined || person === undefined ? null : (
          <LaidCards
            key={seat.id}
            label={words.inFrontOf(seat.name)}
            laid={person.table}
            box={box}
            width={places.mini}
          />
        );
      })}
      {you === null ? null : (
        <LaidCards
          label={words.inFrontOfYou}
          laid={view.people[you]?.table ?? []}
          box={places.yours}
          width={places.mini}
        />
      )}
    </div>
  );
}
