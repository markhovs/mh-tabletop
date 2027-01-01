import { whoPlayed } from '@mh-tabletop/platform';
import { cx, type ResultProps } from '@mh-tabletop/ui';
import type { CSSProperties } from 'react';

import { characterArt } from '../art';
import { roles } from '../content/roles';
import { endings, endingsOfThree } from '../content/story';
import { words } from '../content/table';
import type { ShootoutView } from '../types';
import { titleSize } from './fit';
import s from './result.module.css';
import { isThreeWay } from './three';

/** How a game for three ended, if it was one. */
function endingOf(view: ShootoutView): { title: string; why: string } | null {
  const [winner] = view.won?.players ?? [];
  const role = view.people[winner ?? '']?.role;
  if (!isThreeWay(view) || role === undefined || role === null || role === 'sheriff')
    return null;
  const left = Object.values(view.people).filter((p) => !p.out).length;
  return {
    title: endingsOfThree.title(role),
    why: left > 1 ? endingsOfThree.ownTarget : endingsOfThree.lastStanding,
  };
}

/** Who won and why, with everyone's role turned over. */
export function Result({ view, room, you }: ResultProps<ShootoutView>) {
  if (view.won === null) return null;
  const { side, players: winners } = view.won;
  const ending = endingOf(view);
  const everyone = whoPlayed(room).flatMap((seat) => {
    const person = view.people[seat.id];
    return person === undefined
      ? []
      : [{ ...seat, ...person, won: winners.includes(seat.id) }];
  });
  return (
    <div className={s.result}>
      <h2 className={s.title}>{ending?.title ?? endings[side].title}</h2>
      <p>{ending?.why ?? endings[side].why}</p>
      <ul
        aria-label={words.whoWasWho}
        className={s.people}
        style={{ '--count': everyone.length } as CSSProperties}
      >
        {everyone.map(({ id, name, character, role, out, won }, i) => {
          const called = id === you ? words.you : name;
          return (
            <li
              key={id}
              className={cx(s.person, won && s.won, out && s.out)}
              style={{ '--i': i } as CSSProperties}
            >
              <img src={characterArt[character]} alt="" draggable={false} />
              <span className={s.role}>{role === null ? '' : roles[role].name}</span>
              <span
                className={s.name}
                style={{ fontSize: `${titleSize(called, { room: 6.4, most: 0.95 })}em` }}
              >
                {called}
              </span>
              {won ? <span className="sr-only">{words.won}</span> : null}
              {out ? <span className="sr-only">{words.out}</span> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
