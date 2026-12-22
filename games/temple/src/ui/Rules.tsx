import type { RulesProps } from '@mh-tabletop/ui';

import { doorArt, portraitOf } from '../art';
import { credits, intro, many, sections, who } from '../content/how-to-play';
import { setups } from '../content/setup';
import { chambers } from '../content/words';
import type { Chamber, Role } from '../types';
import { cx } from './cx';
import s from './rules.module.css';

const KINDS = Object.keys(chambers) as Chamber[];

const Side = ({ side }: { side: Role }) => (
  <div className={s.side}>
    <img src={portraitOf(side, 0)} alt="" draggable={false} />
    <p>
      <b>{who[side][0]}</b>
      {who[side][1]}
    </p>
  </div>
);

/** How the game is played, with what a game for as many as there are is played with. */
export function Rules({ players }: RulesProps) {
  return (
    <article className={s.sheet}>
      <p>{intro}</p>
      <ul className={s.chambers}>
        {KINDS.map((what) => (
          <li key={what}>
            <span className={s.chamber}>
              <img src={doorArt[what]} alt="" draggable={false} />
              <img src={doorArt.frame} alt="" draggable={false} />
            </span>
            {chambers[what]}
          </li>
        ))}
      </ul>
      <h3 className={s.title}>{who.title}</h3>
      <Side side="adventurer" />
      <Side side="guardian" />
      <p>{who.secret}</p>
      {sections.map(({ title, lines }) => (
        <section key={title}>
          <h3 className={s.title}>{title}</h3>
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>
      ))}
      <h3 className={s.title}>{many.title}</h3>
      <table aria-label={many.title} className={s.many}>
        <thead>
          <tr>
            {many.columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.entries(setups).map(([count, setup]) => (
            <tr
              key={count}
              className={cx(Number(count) === players && s.here)}
              aria-current={Number(count) === players || undefined}
            >
              <th scope="row">{count}</th>
              <td>{setup.adventurers}</td>
              <td>{setup.guardians}</td>
              <td>{setup.gold}</td>
              <td>{setup.fire}</td>
              <td>{setup.empty}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>{many.spare}</p>
      <p className={s.credits}>{credits}</p>
    </article>
  );
}
