import type { PlayerId } from '@mh-tabletop/platform';
import { characterArt } from '../art';
import { cards } from '../content/cards';
import { characters } from '../content/characters';
import { roles } from '../content/roles';
import { words } from '../content/table';
import { weapon } from '../content/weapon';
import { kindOf } from '../deck';
import type { ShootoutView } from '../types';
import { CardFace } from './CardFace';
import s from './closeup.module.css';
import { cx } from './cx';
import { Bullet, Sight } from './Drawn';
import { stillIn } from './still-in';

/** Everything there is to know about a player: who they play, and what their cards do. */
export function CloseUp({ view, id }: { view: ShootoutView; id: PlayerId }) {
  const person = view.people[id];
  if (person === undefined) return null;
  const { character, lives, maxLives, cards: held, role, out, distance, table } = person;
  const you = id === view.you;
  const { name, text } = characters[character];
  const armed = table.some((card) => cards[kindOf(card)].range !== undefined);
  const near = distance !== null && view.reach !== null && distance <= view.reach;
  return (
    <div className={s.page}>
      <div className={s.bill}>
        <img src={characterArt[character]} alt="" draggable={false} className={s.face} />
        <div className={s.about}>
          <h3 className={s.name}>{name}</h3>
          <p>{text}</p>
          <p className={s.lives} role="img" aria-label={words.lives(lives, maxLives)}>
            {Array.from({ length: maxLives }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: lives are alike, and only their number changes
              <Bullet key={i} className={cx(s.life, i >= lives && s.gone)} />
            ))}
          </p>
        </div>
        <p className={s.role}>
          {role === null ? (
            words.secretRole
          ) : (
            <>
              <b>{roles[role].name}.</b> {roles[role].goal}
            </>
          )}
        </p>
      </div>
      <p>
        {[
          out ? words.out : words.inHand(held),
          distance === null ? '' : words.away(distance, near),
        ]
          .filter(Boolean)
          .join(', ')}
      </p>
      <p>
        <b>{words.stillIn}:</b> {stillIn(view)}
      </p>
      <ul aria-label={you ? words.inFrontOfYou : words.inFrontOfThem} className={s.cards}>
        {table.map((card) => (
          <li key={card}>
            <span className={s.card}>
              <CardFace card={card} />
            </span>
            <p>
              <b>{cards[kindOf(card)].name}.</b> {cards[kindOf(card)].text}
            </p>
          </li>
        ))}
        {armed || out ? null : (
          <li>
            <span className={cx(s.card, s.sight)}>
              <Sight />
            </span>
            <p>
              <b>{weapon.name}.</b> {words.weapon(weapon.range)}
            </p>
          </li>
        )}
      </ul>
    </div>
  );
}
