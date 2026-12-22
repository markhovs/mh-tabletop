import type { PlayerProps } from '@mh-tabletop/ui';

import { characterArt } from '../art';
import { characters } from '../content/characters';
import { roles } from '../content/roles';
import { words } from '../content/table';
import type { Intent, ShootoutView } from '../types';
import { cx } from './cx';
import { Bullets, Sight, Star } from './Drawn';
import { useFocus } from './Focus';
import { titleSize } from './fit';
import { duelists, tapPlayer, targets } from './play';
import s from './poster.module.css';
import { huntedBy } from './three';

/** A player: a wanted poster with their face, lives, cards and what is known of them. */
export function Poster(props: PlayerProps<ShootoutView, Intent>) {
  const { seatId, name, view, active } = props;
  const { focus, act } = useFocus(props);
  const person = view.people[seatId];
  if (person === undefined) return null;
  const { character, lives, maxLives, cards, role, distance, borrowed, ghost } = person;
  // A ghost plays like everyone else.
  const out = person.out && !ghost;
  const you = seatId === view.you;
  // Roles are what everyone looks at then, so nothing lies over them.
  const over = view.won !== null;
  // The star already says who the sheriff is.
  const told = role !== null && (role !== 'sheriff' || you || person.out || over);
  const near = distance !== null && view.reach !== null && distance <= view.reach;
  const size = titleSize(name, { room: 7, most: 1.15 });
  const inSight = targets(view, focus);
  const lit = inSight.has(seatId);
  // Everyone else steps back from a duel.
  const aside = duelists(view)?.includes(seatId) === false;
  // Where turns go the other way, who is next needs saying.
  const upNext =
    view.events?.now === 'gold-fever' && view.events.after === seatId && !over;
  const faded = inSight.size > 0 && !lit && !you;
  return (
    <div
      data-poster={seatId}
      data-ghost={ghost || undefined}
      className={cx(
        s.seat,
        active && s.active,
        out && s.out,
        lit && s.lit,
        faded && s.faded,
        aside && s.aside,
        told && s.told,
        ghost && s.ghost,
        view.events?.now === 'hangover' && s.sober,
      )}
    >
      <div className={s.paper}>
        <span className={s.nail} />
        <span className={s.mug}>
          <img
            src={characterArt[character]}
            alt={characters[character].name}
            draggable={false}
          />
          {out ? (
            <svg viewBox="0 0 10 10" preserveAspectRatio="none" className={s.cross}>
              <title>{words.out}</title>
              <path d="M1 1 9 9M9 1 1 9" stroke="currentColor" strokeWidth="1.1" />
            </svg>
          ) : null}
          {told ? (
            <span
              data-role
              className={s.role}
              style={{
                fontSize: `${titleSize(roles[role].name, { room: 6.4, most: 1 })}em`,
              }}
            >
              {roles[role].name}
            </span>
          ) : null}
        </span>
        <span
          className={cx(s.name, size < 0.9 && s.long)}
          style={size < 0.9 ? undefined : { fontSize: `${size}em` }}
        >
          {name}
        </span>
        <span className={s.lives} role="img" aria-label={words.lives(lives, maxLives)}>
          <Bullets lives={lives} of={maxLives} className={s.life} gone={s.gone} />
        </span>
      </div>
      {borrowed === null || out ? null : (
        <span
          data-borrowed
          className={s.borrowed}
          role="img"
          aria-label={words.borrowing(characters[borrowed].name)}
        >
          <img src={characterArt[borrowed]} alt="" draggable={false} />
        </span>
      )}
      {huntedBy(view) === seatId && !over ? (
        <span className={s.hunted} role="img" aria-label={words.yourTarget}>
          <Sight />
        </span>
      ) : null}
      {role === 'sheriff' ? (
        <span data-star className={s.star} role="img" aria-label={roles.sheriff.name}>
          <Star />
        </span>
      ) : null}
      {ghost || upNext ? (
        <span className={s.pennant}>{ghost ? words.ghost : words.upNext}</span>
      ) : null}
      {distance === null || over ? null : (
        <span
          className={cx(s.mark, s.away, near && s.near)}
          role="img"
          aria-label={words.away(distance, near)}
        >
          <Sight />
          <b>{distance}</b>
        </span>
      )}
      {you || out || over ? null : (
        <span className={cx(s.mark, s.count)} role="img" aria-label={words.inHand(cards)}>
          {cards}
        </span>
      )}
      <button
        type="button"
        data-player={seatId}
        aria-label={lit ? words.aimAt(name) : words.lookAt(name)}
        disabled={faded}
        className={s.touch}
        onClick={() => act(tapPlayer(view, focus, seatId))}
      />
    </div>
  );
}
