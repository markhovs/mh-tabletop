import { cardArt, characterArt, roleArt } from '../art';
import { cards } from '../content/cards';
import { characters } from '../content/characters';
import { credits, howToPlay, lists } from '../content/how-to-play';
import { roles } from '../content/roles';
import s from './rules.module.css';

type Listed = readonly { id: string; name: string; text: string; art: string }[];

const entries = <K extends string, T extends { name: string }>(
  from: Record<K, T>,
  art: Record<K, string>,
  text: (it: T) => string,
): Listed =>
  (Object.keys(from) as K[]).map((id) => ({
    id,
    name: from[id].name,
    text: text(from[id]),
    art: art[id],
  }));

const LISTS: readonly (readonly [string, Listed])[] = [
  [lists.roles, entries(roles, roleArt, ({ goal }) => goal)],
  [lists.cards, entries(cards, cardArt, ({ text }) => text)],
  [lists.characters, entries(characters, characterArt, ({ text }) => text)],
];

/** How the game is played, and everything there is in it. */
export function Rules() {
  return (
    <div className={s.sheet}>
      {howToPlay.map(({ title, lines }) => (
        <section key={title}>
          <h3 className={s.title}>{title}</h3>
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>
      ))}
      {LISTS.map(([title, listed]) => (
        <details key={title}>
          <summary className={s.title}>{title}</summary>
          <ul className={s.list}>
            {listed.map(({ id, name, text, art }) => (
              <li key={id}>
                <img src={art} alt="" draggable={false} />
                <p>
                  <b>{name}.</b> {text}
                </p>
              </li>
            ))}
          </ul>
        </details>
      ))}
      <p className={s.credits}>{credits}</p>
    </div>
  );
}
