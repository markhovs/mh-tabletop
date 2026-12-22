import { owlFor, tallyOf } from '@mh-tabletop/platform';
import { Owl, type ScoreProps } from '@mh-tabletop/ui';

import { scoreArt } from '../art';
import { roles, scoreWords, words } from '../content/words';
import { asGuardian, sidesOf } from '../score';
import type { Role, TempleView } from '../types';
import { cx } from './cx';
import s from './score.module.css';

/** How everyone has done at this table, as a guardian too, and how often each side won. */
export function Score({ games, room, you }: ScoreProps<TempleView>) {
  const sides = Object.entries(sidesOf(games)) as [Role, number][];
  const owlOf = (id: string) =>
    room.seats.find((seat) => seat.id === id)?.owl ?? owlFor(id);
  return (
    <section className={s.score} style={{ backgroundImage: `url(${scoreArt})` }}>
      <h3 className={s.title}>{scoreWords.title}</h3>
      <table aria-label={scoreWords.title} className={s.table}>
        <thead>
          <tr>
            <th scope="col">{scoreWords.player}</th>
            <th scope="col">{scoreWords.won}</th>
            <th scope="col">{scoreWords.played}</th>
            <th scope="col">{scoreWords.asGuardian}</th>
          </tr>
        </thead>
        <tbody>
          {tallyOf(games, room.seats).map(({ id, name, won, played, here }) => {
            const guardian = asGuardian(games, id);
            return (
              <tr key={id} className={cx(id === you && s.you, !here && s.left)}>
                <th scope="row">
                  <span className={s.who}>
                    <span className={s.owl}>
                      <Owl owl={owlOf(id)} />
                    </span>
                    <span className={s.name}>{id === you ? words.you : name}</span>
                    {here ? null : <small> {scoreWords.left}</small>}
                  </span>
                </th>
                <td className={s.won}>{won}</td>
                <td>{played}</td>
                <td>{scoreWords.guardian(guardian.won, guardian.games)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <h4 className={s.subtitle}>{scoreWords.bySide}</h4>
      <ul aria-label={scoreWords.bySide} className={s.sides}>
        {sides.map(([side, won]) => (
          <li key={side} className={s[side]} style={{ flexGrow: won }}>
            <b>{won}</b> <span>{roles[side].many}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
