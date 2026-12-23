import type { TableProps } from '@mh-tabletop/ui';
import type { CSSProperties } from 'react';

import { crew } from '../content/crew';
import { things } from '../content/words';
import type { MutinyIntent, MutinyView } from '../types';
import { Cells } from './Cells';
import { CrewCard } from './CrewCard';
import { ownCard } from './layout';
import { usePlaying } from './Playing';
import { hear } from './sound/play';
import s from './tray.module.css';
import { isAsked } from './turns';

/** Your crew, which only you see, and your cells. */
export function Tray({
  view,
  you,
  send,
  pending,
  connected,
  stage,
}: TableProps<MutinyView, MutinyIntent>) {
  const { now, still } = usePlaying(view);
  if (you === null || now.hand === null) return null;
  const choosing =
    still && view.question.kind === 'lose' && isAsked(view) && pending === null;
  const isOut = now.hand.length > 0 && now.hand.every(({ lost }) => lost);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
    <div
      role="group"
      aria-label={things.yourCrew}
      data-place="yours"
      className={s.tray}
      style={{ '--w': `${ownCard(stage)}px` } as CSSProperties}
    >
      {now.hand.map(({ who, lost }, i) =>
        choosing && !lost ? (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: a card is known by its place
            key={i}
            type="button"
            data-ambient
            aria-label={crew[who].name}
            disabled={!connected}
            className={s.pick}
            onClick={() => {
              hear('press');
              send({ type: 'lose', step: view.asked, card: i });
            }}
          >
            <CrewCard who={who} />
          </button>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: a card is known by its place
          <span key={i} className={s.card}>
            <CrewCard who={who} lost={lost} />
          </span>
        ),
      )}
      <span className={s.has}>
        {isOut ? things.left : <Cells count={now.cells[you] ?? 0} />}
      </span>
    </div>
  );
}
