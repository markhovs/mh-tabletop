import type { RulesProps } from '@mh-tabletop/ui';

import { actions } from '../content/crew';
import { credits, intro, sections, turn, twoPlayers } from '../content/how-to-play';
import { CHARACTERS } from '../types';
import { CrewCard } from './CrewCard';
import s from './rules.module.css';

/** How the game is played. */
export function Rules({ players, options }: RulesProps) {
  return (
    <article className={s.sheet}>
      <p>{intro}</p>
      <h3>{turn.title}</h3>
      <ul className={s.always}>
        {turn.always.map(({ act, text }) => (
          <li key={act}>
            <b>{actions[act].name}</b>
            {text}
          </li>
        ))}
      </ul>
      <p>{turn.claim}</p>
      <ul className={s.crew}>
        {CHARACTERS.map((who) => (
          <li key={who}>
            <CrewCard who={who} full />
          </li>
        ))}
      </ul>
      {sections.map(({ title, lines }) => (
        <section key={title}>
          <h3>{title}</h3>
          <ul className={s.lines}>
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ))}
      {players > 2 ? null : (
        <section>
          <h3>{twoPlayers.title}</h3>
          <ul className={s.lines}>
            {[
              ...twoPlayers.lines,
              ...(options.pick === true ? [twoPlayers.pick] : []),
            ].map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      )}
      <p className={s.credits}>{credits}</p>
    </article>
  );
}
