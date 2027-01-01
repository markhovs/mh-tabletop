import type { RoomView } from '@mh-tabletop/platform';
import { whoPlayed } from '@mh-tabletop/platform';
import { Owl, useScript } from '@mh-tabletop/ui';
import { useRef, useState } from 'react';

import { ending } from '../content/words';
import type { MutinyView } from '../types';
import s from './ending.module.css';
import { hear } from './sound/play';
import { endingTime } from './staging';

/** Whoever is the last one with crew on board. */
export const winnerOf = ({ players, cards }: MutinyView) =>
  players.find((id) => cards[id]?.includes(null));

/** The end: the planet lights up the bridge, and whoever is left takes it. */
export function Ending({
  view,
  room,
  you,
}: {
  view: MutinyView;
  room: RoomView<MutinyView>;
  you: string | null;
}) {
  const veil = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  // Once it was told, the stage leaves it to the result.
  const [told, setTold] = useState(false);
  useScript(({ at, move }) => {
    hear('win');
    move(veil.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 900, fill: 'both' });
    move(
      words.current,
      [
        { opacity: 0, transform: 'translateY(30px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 900, delay: 350, easing: 'ease', fill: 'both' },
    );
    at(endingTime(), () => setTold(true));
  });
  const winner = whoPlayed(room).find(({ id }) => id === winnerOf(view));
  if (winner === undefined) return null;
  const isYou = winner.id === you;
  return (
    <div ref={veil} aria-hidden="true" data-ending className={s.ending}>
      {told ? null : (
        <div ref={words}>
          <span className={s.owl}>
            <Owl owl={winner.owl} />
          </span>
          <h2>{ending.title(isYou, winner.name)}</h2>
          <p>{ending.text(isYou)}</p>
        </div>
      )}
    </div>
  );
}
