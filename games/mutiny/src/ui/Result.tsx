import { Owl, type ResultProps } from '@mh-tabletop/ui';

import { useState } from 'react';

import { ending } from '../content/words';
import type { MutinyView } from '../types';
import { winnerOf } from './Ending';
import s from './result.module.css';

/** Who has the bridge now. */
export function Result({ view, room, you }: ResultProps<MutinyView>) {
  // Whoever won may leave the table while the others still look at this.
  const [winner] = useState(() => room.seats.find(({ id }) => id === winnerOf(view)));
  if (winner === undefined) {
    return (
      <div className={s.result}>
        <h2>{ending.gone}</h2>
      </div>
    );
  }
  const isYou = winner.id === you;
  return (
    <div className={s.result}>
      <span className={s.owl}>
        <Owl owl={winner.owl} />
      </span>
      <h2>{ending.title(isYou, winner.name)}</h2>
      <p>{ending.text(isYou)}</p>
    </div>
  );
}
