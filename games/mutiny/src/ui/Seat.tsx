import { Owl, type PlayerProps } from '@mh-tabletop/ui';

import { things } from '../content/words';
import type { MutinyIntent, MutinyView, Question } from '../types';
import { Cells } from './Cells';
import { CrewCard } from './CrewCard';
import { cx } from './cx';
import { usePlaying } from './Playing';
import s from './seat.module.css';
import { hear } from './sound/play';
import { targetsOf } from './turns';

type Props = PlayerProps<MutinyView, MutinyIntent>;

/** A player on the bridge: their crew and their cells. Your own seat is only your owl. */
export const Seat = (props: Props) =>
  props.seatId === props.view.you ? <Self {...props} /> : <Other {...props} />;

const Self = ({ owl, name, view }: Props) => {
  const { now } = usePlaying(view);
  return (
    <div className={s.box}>
      <div className={cx(s.self, now.turn === view.you && s.turn)}>
        <span className={s.owl}>
          <Owl owl={owl} />
        </span>
        <b>{name}</b>
      </div>
    </div>
  );
};

/** Whether the table waits for `id`. */
function isThinking(question: Question, turn: string, id: string) {
  if ('waiting' in question) return question.waiting.includes(id);
  if ('of' in question) return question.of === id;
  return question.kind !== 'over' && turn === id;
}

function Other({ seatId, name, owl, view, send, pending, connected }: Props) {
  const { now, open, aim } = usePlaying(view);
  const cards = now.cards[seatId];
  if (cards === undefined) return null;
  const isOut = cards.length > 0 && !cards.includes(null);
  const may =
    aim !== null &&
    open &&
    pending === null &&
    connected &&
    targetsOf(view, aim).includes(seatId);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
    <div role="group" aria-label={things.crewOf(name)} className={s.box}>
      <div
        className={cx(
          s.seat,
          now.turn === seatId && !isOut && s.now,
          isOut && s.gone,
          may && s.can,
        )}
        data-ambient
      >
        <div className={s.head}>
          <span className={s.owl}>
            <Owl owl={owl} />
          </span>
          <b>{name}</b>
          {open && isThinking(view.question, view.turn, seatId) ? (
            <span aria-hidden="true" data-ambient className={s.thinks}>
              <i />
              <i />
              <i />
            </span>
          ) : null}
        </div>
        <div className={s.row}>
          {cards.map((who, i) => (
            <CrewCard
              // biome-ignore lint/suspicious/noArrayIndexKey: a card is known by its place
              key={i}
              who={who}
              lost={who !== null}
              className={s.card}
            />
          ))}
          <span className={s.has}>
            {isOut ? things.out : <Cells count={now.cells[seatId] ?? 0} />}
          </span>
        </div>
        {may && aim !== null ? (
          <button
            type="button"
            aria-label={things.choose(name)}
            className={s.touch}
            onClick={() => {
              hear('press');
              send({ type: 'act', step: view.asked, act: aim, at: seatId });
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
