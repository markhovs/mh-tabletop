import { owlFor, tallyOf } from '@mh-tabletop/platform';
import { cx, Owl, type ScoreProps } from '@mh-tabletop/ui';
import type { CSSProperties } from 'react';

import { roleArt } from '../art';
import { scoreWords } from '../content/table';
import { sheriffOf, sidesOf } from '../score';
import type { ShootoutView, Side } from '../types';
import s from './score.module.css';

/** The picture each side goes under. */
const sideArt: Record<Side, string> = {
  law: roleArt.sheriff,
  outlaws: roleArt.outlaw,
  renegade: roleArt.renegade,
};

/** How everyone has done at this table, as sheriff too, and how often each side won. */
export function Score({ games, room, you }: ScoreProps<ShootoutView>) {
  const rows = tallyOf(games, room.seats);
  const sides = Object.entries(sidesOf(games)) as [Side, number][];
  const owlOf = (id: string) =>
    room.seats.find((seat) => seat.id === id)?.owl ?? owlFor(id);
  // It is nailed up once the result has had its moment.
  const count = games.at(-1)?.players.length ?? 0;
  return (
    <section className={s.score} style={{ '--count': count } as CSSProperties}>
      <div className={s.paper}>
        <h3 className={s.title}>{scoreWords.title}</h3>
        <table aria-label={scoreWords.title} className={s.table}>
          <thead>
            <tr>
              <th scope="col">{scoreWords.player}</th>
              <th scope="col" className={s.number}>
                {scoreWords.won}
              </th>
              <th scope="col" className={s.number}>
                {scoreWords.played}
              </th>
              <th scope="col" className={s.sheriff}>
                {scoreWords.asSheriff}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const record = sheriffOf(games, row.id);
              return (
                <tr
                  key={row.id}
                  className={cx(row.id === you && s.you, !row.here && s.left)}
                  style={{ '--i': i } as CSSProperties}
                >
                  <th scope="row">
                    <span className={s.who}>
                      <span className={s.face}>
                        <Owl owl={owlOf(row.id)} />
                      </span>
                      <span className={s.name}>
                        {row.id === you ? scoreWords.you : row.name}
                      </span>
                      {row.here ? null : ' '}
                      {row.here ? null : <small>{scoreWords.left}</small>}
                    </span>
                  </th>
                  <td className={cx(s.number, s.won)}>{row.won}</td>
                  <td className={s.number}>{row.played}</td>
                  <td className={cx(s.sheriff, record.games === 0 && s.never)}>
                    {scoreWords.sheriff(record.won, record.games)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <h4 className={s.subtitle}>{scoreWords.bySide}</h4>
        <ul aria-label={scoreWords.bySide} className={s.sides}>
          {sides.map(([side, won], i) => (
            <li
              key={side}
              className={s[side]}
              style={{ flexGrow: won, '--i': i } as CSSProperties}
            >
              <img src={sideArt[side]} alt="" draggable={false} />
              <b>{won}</b> <span>{scoreWords.sides[side]}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
