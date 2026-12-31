import { cx, Hand, type TableProps } from '@mh-tabletop/ui';
import { type CSSProperties, useRef, useState } from 'react';

import { cards } from '../content/cards';
import { buttons } from '../content/signs';
import { words } from '../content/table';
import { faceOf, kindOf } from '../deck';
import type { CardId, Intent, ShootoutView } from '../types';
import { Bill } from './Bill';
import { CardFace } from './CardFace';
import { playerAt } from './dropped';
import { useFocus } from './Focus';
import { countsAs, InForce } from './in-force';
import { handCard } from './layout';
import { Press } from './Press';
import { elementAt } from './places';
import { abilityOf, dropped, playable, startAbility, tapCard, up } from './play';
import { cameFrom, newSince, type Spot } from './script';
import { bill, sign } from './sign';
import { useDealtSound } from './sound/play';
import s from './tray.module.css';

/**
 * Your hand, with a sign that says what is going on. When something is up to
 * you, the sign grows into a bill with what you can do about it.
 */
export function Tray(props: TableProps<ShootoutView, Intent>) {
  const { view, room, stage, you } = props;
  const { focus, busy, act } = useFocus(props);
  const holding = useRef<HTMLDivElement>(null);
  const nameOf = (id: string) => room.seats.find((seat) => seat.id === id)?.name ?? '';
  const inForce = view.events?.now ?? null;
  const upright = stage.width < 640;
  const short = stage.piece < 1;
  const open = bill(view, focus, nameOf);

  // Where the cards that are new in your hand came from, for as long as they arrive.
  const newest = view.log.at(-1)?.id ?? 0;
  const [dealt, setDealt] = useState({
    seen: newest,
    hand: view.hand,
    from: {} as Record<CardId, Spot>,
  });
  if (dealt.seen !== newest || dealt.hand.length !== view.hand.length) {
    const fresh = view.hand.filter((card) => !dealt.hand.includes(card));
    setDealt({
      seen: newest,
      hand: view.hand,
      from: cameFrom(fresh, newSince(view.log, dealt.seen), you),
    });
  }
  useDealtSound(dealt.from);
  const dealFrom = (card: string) => {
    const box = elementAt(dealt.from[card] ?? 'deck', card, you)?.getBoundingClientRect();
    return box === undefined
      ? null
      : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  };

  /** On a player, a card is aimed at them. Anywhere else on the table it is just played. */
  const drop = (card: CardId, at: { x: number; y: number }) => {
    const onTable = at.y < (holding.current?.getBoundingClientRect().top ?? 0);
    const outcome = dropped(view, focus, card, playerAt(at), onTable);
    if (outcome !== null) act(outcome);
  };

  const end = (
    <Press
      disabled={busy || !view.moves.some((move) => move.type === 'end')}
      onClick={() => act({ send: { type: 'end' } })}
    >
      {buttons.endTurn}
    </Press>
  );
  const ability = abilityOf(view);
  const start = startAbility(view);
  const press =
    ability === null ? null : (
      <Press
        disabled={busy || start === null}
        onClick={() => {
          if (start !== null) act(start);
        }}
      >
        {buttons.ability[ability]}
      </Press>
    );
  const said = (
    <p role="status" className={s.sign}>
      {sign(view, focus, nameOf)}
    </p>
  );
  const grown = open === null ? null : <Bill bill={open} busy={busy} act={act} />;
  const hand = (
    <InForce value={inForce}>
      <div ref={holding} data-spot="hand" className="min-w-0 max-w-full">
        <Hand
          label={words.hand}
          cards={view.hand.map((card) => {
            const { value, suit: printed } = faceOf(card);
            const suit = countsAs(printed, inForce);
            return {
              id: card,
              label: `${cards[kindOf(card)].name}, ${value}${suit}`,
              face: (
                <span data-held={card} className="block size-full">
                  <CardFace card={card} />
                </span>
              ),
              disabled: !playable(view, focus, card),
            };
          })}
          disabled={busy}
          lifted={up(view, focus)}
          onLift={(card) =>
            act(card === null ? { focus: null } : tapCard(view, focus, card))
          }
          onPlay={(card) => act(tapCard(view, focus, card))}
          onDrop={drop}
          dealFrom={dealFrom}
        />
      </div>
    </InForce>
  );
  // The hand sizes itself from one step of the frame: a card is 16 of them wide.
  const style = { '--og-step': `${handCard(stage) / 16}px` } as CSSProperties;
  if (upright) {
    return (
      <div className="flex w-full flex-col items-center gap-2" style={style}>
        {/* Ending the turn is out of the way of the bill's own button. */}
        <div className={cx('relative flex w-full', s.narrow)}>
          <div
            className={cx(
              'flex w-full items-stretch gap-3',
              grown !== null && 'invisible',
            )}
          >
            {press === null ? (
              end
            ) : (
              <div className={cx('flex shrink-0 gap-3', s.tight)}>
                {end}
                {press}
              </div>
            )}
            {said}
          </div>
          {grown}
        </div>
        {hand}
      </div>
    );
  }
  return short ? (
    <div className="relative flex min-w-0 items-end gap-3" style={style}>
      {hand}
      <div className={cx('flex w-44 shrink-0 flex-col gap-2 pb-2', s.low)}>
        {said}
        {press === null ? (
          end
        ) : (
          <div className={cx('flex gap-3', s.tight)}>
            {end}
            {press}
          </div>
        )}
      </div>
      {grown === null ? null : <div className={s.above}>{grown}</div>}
    </div>
  ) : (
    <div className="flex min-w-0 items-end gap-5" style={style}>
      <div className="flex min-w-0 flex-col items-center gap-3">
        <div className={cx('relative', s.wide)}>
          {said}
          {grown}
        </div>
        {hand}
      </div>
      <div
        className={cx('flex shrink-0 flex-col gap-2 pb-4', press !== null && s.column)}
      >
        {press}
        {end}
      </div>
    </div>
  );
}
