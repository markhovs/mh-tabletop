import { Sheet, type TableProps } from '@mh-tabletop/ui';
import { useEffect, useState } from 'react';

import { back, room as saloon } from '../art';
import { cards } from '../content/cards';
import { words } from '../content/table';
import { kindOf } from '../deck';
import type { Intent, ShootoutView } from '../types';
import { CardFace } from './CardFace';
import { CloseUp } from './CloseUp';
import { cx } from './cx';
import { EventBoard } from './EventBoard';
import { EventPanel } from './EventPanel';
import { useFocus } from './Focus';
import { InForce } from './in-force';
import { LaidCards } from './LaidCards';
import { arrange, type Box } from './layout';
import { choose, duelists, offer, pickable, ready, tapLaid } from './play';
import { Scene, useScene } from './Scene';
import { Shelf } from './Shelf';
import s from './table.module.css';

const at = ({ x, y, width, height }: Box) => ({ left: x, top: y, width, height });

/** The saloon, with the piles in the middle and everyone's cards in front of them. */
export function Table(props: TableProps<ShootoutView, Intent>) {
  const { view, room, you, stage, insets, seats, layout } = props;
  const { focus, setFocus, busy, act } = useFocus(props);
  // Everyone in turn order from the player after you, as the frame seats them.
  const mine = room.seats.findIndex((seat) => seat.id === room.you);
  const others = [
    ...room.seats.slice(mine + 1),
    ...room.seats.slice(0, Math.max(0, mine)),
  ];
  const { events } = view;
  const [reading, setReading] = useState(false);
  const places = arrange(others.length, stage, insets, {
    you: you === null ? undefined : seats[you]?.x,
    events: events !== null,
  });
  const tied = events?.now === 'lasso';
  const scene = useScene(view);
  const { discard } = view;
  // The pile as it looked before, for as long as its new card is on the way.
  const [pile, setPile] = useState({ top: discard, under: discard });
  if (pile.top !== discard) setPile({ top: discard, under: pile.top });
  const lying = discard !== null && scene.arriving.has(discard) ? pile.under : discard;
  // A sheet closes by itself.
  const holding = focus !== null && focus.on !== 'person';
  useEffect(() => {
    if (!holding) return;
    const letGo = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFocus(null);
    };
    window.addEventListener('keydown', letGo);
    return () => window.removeEventListener('keydown', letGo);
  }, [holding, setFocus]);
  const offered = offer(view, focus);
  const settling = new Set(view.settling);
  const laidByYou = you === null ? [] : (view.people[you]?.table ?? []);
  const pick = {
    cards: new Set(laidByYou.filter((card) => pickable(view, card))),
    ready: new Set(laidByYou.filter((card) => ready(view, card))),
    up: focus?.on === 'card' && laidByYou.includes(focus.card) ? focus.card : null,
    onTap: (card: string) => act(tapLaid(view, focus, card)),
  };
  const looked = focus?.on === 'person' ? focus.id : null;
  const lookedAt = room.seats.find((seat) => seat.id === looked);
  return (
    <InForce value={events?.now ?? null}>
      <div data-table className="absolute inset-0">
        <img
          src={stage.width > stage.height ? saloon.wide : saloon.tall}
          alt=""
          draggable={false}
          className={s.saloon}
        />
        <div className={cx(s.dusk, duelists(view) !== null && s.dark)} />
        <div className={s.lamp} data-lamp />
        {focus === null ? null : (
          // Anywhere else on the table, a tap puts down what you hold.
          <button
            type="button"
            aria-label={words.putDown}
            className={s.saloon}
            onClick={() => act({ focus: null })}
          />
        )}
        <section
          aria-label={words.deck}
          data-spot="deck"
          className={s.spot}
          style={at(places.deck)}
        >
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
          data-spot="discard"
          className={s.spot}
          style={at(places.discard)}
        >
          {lying === null ? (
            <div className={s.empty}>
              <span className="sr-only">{words.nothingDiscarded}</span>
            </div>
          ) : (
            <div className={`${s.card} size-full`}>
              <span className="sr-only">{cards[kindOf(lying)].name}</span>
              <CardFace card={lying} />
            </div>
          )}
        </section>
        {events === null || places.board === null ? null : (
          <>
            <EventBoard
              events={events}
              board={places.board}
              onRead={() => setReading(true)}
            />
            <Sheet
              open={reading && view.won === null}
              onClose={() => setReading(false)}
              title={words.events}
              side={layout === 'compact' ? 'bottom' : 'right'}
            >
              <EventPanel events={events} />
            </Sheet>
          </>
        )}
        {others.map((seat, i) => {
          const box = places.laid[i];
          const person = view.people[seat.id];
          return box === undefined || person === undefined ? null : (
            <LaidCards
              key={seat.id}
              label={words.inFrontOf(seat.name)}
              player={seat.id}
              laid={person.table}
              arriving={scene.arriving}
              box={box}
              width={places.mini}
              stageWidth={stage.width}
              settling={settling}
              tied={tied}
            />
          );
        })}
        {you === null ? null : (
          <LaidCards
            label={words.inFrontOfYou}
            player={you}
            laid={laidByYou}
            arriving={scene.arriving}
            box={places.yours}
            width={places.mini}
            stageWidth={stage.width}
            settling={settling}
            tied={tied}
            pick={pick}
          />
        )}
        {offered === null ? null : (
          <Shelf
            offered={offered.cards}
            chosen={
              focus?.on === 'take' ? focus.take : focus?.on === 'card' ? focus.card : null
            }
            box={places.shelf}
            largest={Math.round(Math.min(150, places.pile * 1.3))}
            // Someone who only watches sees them, too, but has no sign to read them on.
            disabled={you === null || (busy && offered.yours)}
            onTap={(take) => act(choose(view, focus, take))}
          />
        )}
        {[scene, ...scene.past].map(({ number, cues }, i) => (
          <Scene
            key={number}
            cues={cues}
            past={i > 0}
            you={view.you}
            width={places.pile}
            land={scene.land}
          />
        ))}
        <Sheet
          open={looked !== null}
          onClose={() => act({ focus: null })}
          title={looked === you ? words.you : (lookedAt?.name ?? '')}
          side={layout === 'compact' ? 'bottom' : 'right'}
        >
          {looked === null ? null : (
            <CloseUp
              view={view}
              id={looked}
              nameOf={(id) => room.seats.find((seat) => seat.id === id)?.name ?? ''}
            />
          )}
        </Sheet>
      </div>
    </InForce>
  );
}
