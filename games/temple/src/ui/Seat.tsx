import { Owl, type PlayerProps } from '@mh-tabletop/ui';

import { keyArt, nameArt, portraitOf } from '../art';
import { roles, words } from '../content/words';
import type { TempleIntent, TempleView } from '../types';
import { cx } from './cx';
import { Door } from './Door';
import { usePlaying } from './Playing';
import s from './seat.module.css';
import { opensFor } from './turns';

type Props = PlayerProps<TempleView, TempleIntent>;

/** A player in the hall: their name in stone, over their chambers. Your own seat shows who you are. */
export const Seat = (props: Props) =>
  props.seatId === props.view.you ? (
    <Self view={props.view} layout={props.layout} />
  ) : (
    <Other {...props} />
  );

/** Your portrait, and what it means where there is room for no more than a word. */
function Self({ view: { role, face }, layout }: Pick<Props, 'view' | 'layout'>) {
  if (role === null || face === null) return null;
  return (
    <div className={cx(s.self, layout === 'compact' && s.small)}>
      <img src={portraitOf(role, face)} alt={roles[role].you} draggable={false} />
      {layout === 'compact' ? <span aria-hidden="true">{roles[role].name}</span> : null}
    </div>
  );
}

function Other({ seatId, name, owl, view, send, pending, connected }: Props) {
  const { now, step, still, covered, direct, pick } = usePlaying(view);
  const doors = now.doors[seatId];
  if (doors === undefined) return null;
  const may =
    still && !covered && pending === null && connected && opensFor(view, seatId);
  const holds = now.key === seatId;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
    <div role="group" aria-label={words.chambersOf(name)} className={s.box}>
      <div className={cx(s.seat, may && s.can)} data-ambient>
        <div className={s.head}>
          <div
            className={cx(s.name, holds && s.holder)}
            style={{ backgroundImage: `url(${nameArt})` }}
          >
            <span className={s.owl}>
              <Owl owl={owl} />
            </span>
            <span className={s.text}>{name}</span>
          </div>
          {holds ? <Key hidden={step?.act.do === 'open'} /> : null}
        </div>
        <div className={s.doors}>
          {doors.map((found, i) => (
            <Door
              // biome-ignore lint/suspicious/noArrayIndexKey: a door is known by its place
              key={i}
              found={found}
              spot={`${seatId}:${i}`}
              number={i + 1}
              onOpen={
                may && direct && found === null
                  ? () => send({ type: 'open', of: seatId, door: i })
                  : undefined
              }
            />
          ))}
        </div>
        {may && !direct ? (
          <button
            type="button"
            aria-label={words.choose(name)}
            className={s.touch}
            onClick={() => pick(seatId)}
          />
        ) : null}
      </div>
    </div>
  );
}

/** The key, beside whoever has it; out of sight while it is on its way. */
export const Key = ({ hidden = false }: { hidden?: boolean }) => (
  <img
    src={keyArt}
    alt={words.key}
    data-key
    draggable={false}
    className={cx(s.key, hidden && s.away)}
  />
);
