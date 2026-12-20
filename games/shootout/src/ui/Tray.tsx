import { Hand, type TableProps } from '@mh-tabletop/ui';
import type { CSSProperties } from 'react';

import { cards } from '../content/cards';
import { words } from '../content/table';
import { faceOf, kindOf } from '../deck';
import type { Intent, ShootoutView } from '../types';
import { CardFace } from './CardFace';
import { handCard } from './layout';
import s from './tray.module.css';

/** Your hand, with a sign that says what is going on, and what you can do about it. */
export function Tray({
  view,
  room,
  you,
  send,
  pending,
  connected,
  stage,
}: TableProps<ShootoutView, Intent>) {
  const { turn, moves } = view;
  const waiting = pending !== null || !connected;
  const name = room.seats.find((seat) => seat.id === turn.player)?.name ?? '';
  const upright = stage.width < 640;
  const short = stage.piece < 1;
  const sign = (
    <p className={s.sign}>{turn.player === you ? words.yourTurn : words.turnOf(name)}</p>
  );
  const end = (
    <button
      type="button"
      className={s.button}
      disabled={waiting || !moves.some((move) => move.type === 'end')}
      onClick={() => send({ type: 'end' })}
    >
      {words.endTurn}
    </button>
  );
  const hand = (
    <Hand
      label={words.hand}
      cards={view.hand.map((card) => {
        const { value, suit } = faceOf(card);
        return {
          id: card,
          label: `${cards[kindOf(card)].name}, ${value}${suit}`,
          face: <CardFace card={card} />,
          disabled: !moves.some(
            (move) =>
              move.type === 'play' && move.card === card && move.target === undefined,
          ),
        };
      })}
      disabled={waiting}
      onLift={() => {}}
      onPlay={(card) => send({ type: 'play', card })}
    />
  );
  // The hand sizes itself from one step of the frame: a card is 16 of them wide.
  const style = { '--og-step': `${handCard(stage) / 16}px` } as CSSProperties;
  if (upright) {
    return (
      <div className="flex w-full flex-col items-center gap-2" style={style}>
        <div className="flex w-full items-center gap-3">
          {sign}
          {end}
        </div>
        {hand}
      </div>
    );
  }
  return short ? (
    <div className="flex min-w-0 items-end gap-3" style={style}>
      {hand}
      <div className="flex w-44 shrink-0 flex-col items-stretch gap-2 pb-2">
        {sign}
        {end}
      </div>
    </div>
  ) : (
    <div className="flex min-w-0 items-end gap-5" style={style}>
      <div className="flex min-w-0 flex-col items-center gap-3">
        {sign}
        {hand}
      </div>
      <div className="pb-4">{end}</div>
    </div>
  );
}
