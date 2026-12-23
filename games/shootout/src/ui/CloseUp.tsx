import type { PlayerId } from '@mh-tabletop/platform';
import { cx } from '@mh-tabletop/ui';
import { characterArt } from '../art';
import { cards } from '../content/cards';
import { characters } from '../content/characters';
import { goalOf, roles } from '../content/roles';
import { words } from '../content/table';
import { weapon } from '../content/weapon';
import { kindOf } from '../deck';
import type { ShootoutView } from '../types';
import { CardFace } from './CardFace';
import s from './closeup.module.css';
import { Bullets, Sight } from './Drawn';
import { stillIn } from './still-in';
import { huntOf, isThreeWay } from './three';

/** Everything there is to know about a player: who they play, and what their cards do. */
export function CloseUp({
  view,
  id,
  nameOf,
}: {
  view: ShootoutView;
  id: PlayerId;
  nameOf(id: PlayerId): string;
}) {
  const person = view.people[id];
  if (person === undefined) return null;
  const {
    character,
    lives,
    maxLives,
    cards: held,
    role,
    out,
    distance,
    table,
    borrowed,
    spare,
  } = person;
  const hunted = huntOf(view, id);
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
          {borrowed === null ? null : (
            <p>
              <b>{words.borrowing(characters[borrowed].name)}:</b>{' '}
              {characters[borrowed].text}
            </p>
          )}
          {spare === null ? null : (
            <p>
              <b>
                {words.secondCharacter}: {characters[spare].name}.
              </b>{' '}
              {characters[spare].text}
            </p>
          )}
          <p className={s.lives} role="img" aria-label={words.lives(lives, maxLives)}>
            <Bullets lives={lives} of={maxLives} className={s.life} gone={s.gone} />
          </p>
        </div>
        <p className={s.role}>
          {role === null ? (
            words.secretRole
          ) : (
            <>
              <b>{roles[role].name}.</b> {goalOf(role, isThreeWay(view))}
              {hunted === null ? null : (
                <>
                  {' '}
                  {hunted === view.you ? words.huntsYou : words.hunts(nameOf(hunted))}.
                </>
              )}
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
              {view.settling.includes(card) ? <> {words.settling}.</> : null}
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
