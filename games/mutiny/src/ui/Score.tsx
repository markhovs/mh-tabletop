import { owlFor, tallyOf } from '@mh-tabletop/platform';
import { Owl, type ScoreProps } from '@mh-tabletop/ui';

import { rooms } from '../art';
import { scoreWords as words } from '../content/words';
import { gamesOf } from '../score';
import type { MutinyView } from '../types';
import { cx } from './cx';
import s from './score.module.css';

/** So many of the last games are drawn, so that they fit a phone. */
const LAST = 6;

/** How everyone has done at this table: a light for every game that was won. */
export function Score({ games, room, you }: ScoreProps<MutinyView>) {
  const owlOf = (id: string) =>
    room.seats.find((seat) => seat.id === id)?.owl ?? owlFor(id);
  return (
    <section className={s.score} style={{ backgroundImage: `url(${rooms.wide})` }}>
      <h3>{words.title}</h3>
      <table aria-label={words.title}>
        <thead className="sr-only">
          <tr>
            <th scope="col">{words.player}</th>
            <th scope="col">{words.games}</th>
            <th scope="col">{words.won}</th>
          </tr>
        </thead>
        <tbody>
          {tallyOf(games, room.seats).map(({ id, name, won, played, here }) => {
            const all = gamesOf(games, id);
            const first = Math.max(0, all.length - LAST);
            return (
              <tr key={id} className={cx(id === you && s.you, !here && s.left)}>
                <th scope="row">
                  <span className={s.who}>
                    <span className={s.owl}>
                      <Owl owl={owlOf(id)} />
                    </span>
                    <span className={s.name}>{id === you ? words.you : name}</span>
                    {here ? null : <small> {words.left}</small>}
                  </span>
                </th>
                <td>
                  <span
                    role="img"
                    aria-label={words.wonOf(won, played)}
                    className={s.lights}
                  >
                    {all.slice(first).map((isWon, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: a game keeps its number
                      <i key={first + i} className={cx(isWon && s.lit)} />
                    ))}
                  </span>
                </td>
                <td className={s.won}>{won}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
