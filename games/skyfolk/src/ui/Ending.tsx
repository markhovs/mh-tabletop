import { cx, Owl, type TableProps, useScript } from '@mh-tabletop/ui';
import { useEffect, useRef, useState } from 'react';

import { sideOf } from '../content/people';
import { ending as words } from '../content/words';
import { homesOf, longestRoute } from '../island';
import type { SkyfolkIntent, SkyfolkView } from '../types';
import { levelOf, STEPS, wonderOf } from '../wonders';
import { clothOf } from './art';
import { Card } from './Card';
import s from './ending.module.css';
import { finaleOf, winText } from './finale';
import { Lanterns } from './Lanterns';
import { hear, hearPoint } from './sound/play';
import type { World } from './world/world';

/** The end: the winner's flag counts their points, and then the sky is theirs. A tap goes on to the result. */
export function Ending({
  view,
  winner,
  room,
  you,
  insets,
  world,
  onEnd,
}: Pick<TableProps<SkyfolkView, SkyfolkIntent>, 'view' | 'room' | 'you' | 'insets'> & {
  winner: string;
  world: World | null;
  onEnd(): void;
}) {
  const [{ parts, won, clear, ends }] = useState(() => finaleOf(view));
  // Whoever won may leave the table meanwhile, or has already.
  const [seat] = useState(() => room.seats.find(({ id }) => id === winner));
  const [title] = useState(() => {
    const { step } = view;
    const winners = (step.kind === 'over' ? step.winners : undefined) ?? [winner];
    const all = [...(room.scores.at(-1)?.players ?? []), ...room.seats];
    return winText(
      winners,
      you,
      (id) => all.findLast((one) => one.id === id)?.name ?? '',
    );
  });
  /** How many parts were counted. */
  const [counted, setCounted] = useState(0);
  const [phase, setPhase] = useState<'counts' | 'won' | 'clear'>('counts');
  const side = sideOf(view.players, winner);
  useScript(({ at }) => {
    const [cottages, windmills] = [
      homesOf(view, winner, false),
      homesOf(view, winner, true),
    ];
    world?.finale();
    parts.forEach(({ source, sum, at: when }, i) => {
      at(when, () => {
        setCounted(i + 1);
        hearPoint(sum);
        world?.route(source === 'route' ? longestRoute(view, winner) : []);
        if (source === 'cottage') world?.light(cottages);
        if (source === 'windmill') world?.light(windmills);
        if (source === 'shore')
          world?.light([...cottages, ...windmills].filter((home) => view.prizes?.[home]));
      });
    });
    at(won, () => {
      setPhase('won');
      hear('win');
      world?.route([]);
      world?.celebrate(side, [...cottages, ...windmills], true);
    });
    at(clear, () => setPhase('clear'));
    at(ends, onEnd);
  });
  const skip = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // One key goes on to the result, unless you are reading something else.
    if (document.querySelector('dialog[open]') === null)
      skip.current?.focus({ preventScroll: true });
  }, []);
  const now = parts[counted - 1];
  const sum = now?.sum ?? 0;
  const wonder = wonderOf(view, winner);
  const finished = wonder !== null && levelOf(view, winner) >= STEPS ? wonder : null;
  const cards = parts
    .slice(0, counted)
    .flatMap(({ landmark }) => (landmark === null ? [] : [landmark]));
  return (
    <button
      ref={skip}
      type="button"
      aria-label={words.skip}
      className={s.ending}
      onClick={() => {
        if (phase === 'counts') hear('win');
        onEnd();
      }}
    >
      <span
        className={cx(s.top, phase === 'clear' && s.gone)}
        style={{ top: insets.top }}
        aria-hidden="true"
      >
        <span className={s.cloth} style={clothOf(side)}>
          <Lanterns lit={sum} goal={view.goal} />
          {seat === undefined ? null : (
            <span className={s.owl}>
              <Owl owl={seat.owl} />
            </span>
          )}
          <b>{sum}</b>
        </span>
        {now === undefined || phase !== 'counts' ? null : (
          <span className={s.part}>
            {words.part(now)} <b>+{now.points}</b>
          </span>
        )}
      </span>
      {phase !== 'counts' ? (
        <span className={s.wins}>
          {title}
          {finished === null ? null : <small>{words.finished(finished)}</small>}
        </span>
      ) : cards.length === 0 ? null : (
        <span className={s.cards} aria-hidden="true">
          {cards.map((kind) => (
            <span key={kind} className={s.card}>
              <Card kind={kind} text="" />
            </span>
          ))}
        </span>
      )}
    </button>
  );
}
