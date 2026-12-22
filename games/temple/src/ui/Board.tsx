import { ROUNDS } from '../content/setup';
import { words } from '../content/words';
import type { TempleView } from '../types';
import s from './board.module.css';
import { Coin, Flame, Torch } from './Drawn';
import type { Places } from './layout';

/** How many torches still burn: one goes out with every round. */
export const burning = ({ round, over }: TempleView) =>
  over?.why === 'time' ? 0 : ROUNDS.length - round + 1;

const Found = ({
  view: { found, total },
  what,
}: {
  view: TempleView;
  what: 'gold' | 'fire';
}) => (
  <span
    role="img"
    aria-label={words.found(what, found[what], total[what])}
    className={s[what]}
  >
    {Array.from({ length: total[what] }, (_, i) =>
      what === 'gold' ? (
        // biome-ignore lint/suspicious/noArrayIndexKey: a place on the altar
        <Coin key={i} found={i < found.gold} />
      ) : (
        // biome-ignore lint/suspicious/noArrayIndexKey: a place on the altar
        <Flame key={i} found={i < found.fire} />
      ),
    )}
  </span>
);

/** The openings of this round: an ember goes out with each. */
const Embers = ({
  view: { left, doors },
  place,
}: {
  view: TempleView;
  place?: (i: number, of: number) => { left: string; top: string };
}) => {
  const all = Object.keys(doors).length;
  return (
    <span role="img" aria-label={words.openingsLeft(left)} className={s.embers}>
      {Array.from({ length: all }, (_, i) => (
        <i
          // biome-ignore lint/suspicious/noArrayIndexKey: a place around the altar
          key={i}
          className={i < all - left ? s.cold : s.ember}
          style={place?.(i, all)}
        />
      ))}
    </span>
  );
};

/** Around the altar, clockwise from the top; as far out as its rim. */
const aroundAltar = (i: number, of: number) => {
  const angle = (i / of) * Math.PI * 2 - Math.PI / 2;
  return {
    left: `${50 + Math.cos(angle) * 58.7}%`,
    top: `${50 + Math.sin(angle) * 58.7}%`,
  };
};

/** The round and what was found: on the altar, or in a strip where there is no room for one. */
export function Board({
  view,
  lit,
  places,
}: {
  view: TempleView;
  /** How many torches burn. */
  lit: number;
  places: Places;
}) {
  const { x, y, width, height } = places.board;
  const box = { left: x, top: y, width, height };
  const round = words.roundOf(view.round, ROUNDS.length);
  if (places.ring !== null) {
    return (
      <div data-place="board" className={s.altar} style={box}>
        <span role="img" aria-label={round} className={s.round}>
          {words.round(view.round)}
        </span>
        <Found view={view} what="gold" />
        <Found view={view} what="fire" />
        <Embers view={view} place={aroundAltar} />
      </div>
    );
  }
  return (
    <div data-place="board" className={s.strip} style={box}>
      <span role="img" aria-label={round} className={s.round}>
        {words.round(view.round)}
      </span>
      <span className={s.torches} aria-hidden="true">
        {ROUNDS.map((each, i) => (
          <Torch key={each} lit={i >= ROUNDS.length - lit} />
        ))}
      </span>
      <span className={s.counts}>
        <Found view={view} what="gold" />
        <Found view={view} what="fire" />
      </span>
      <Embers view={view} />
    </div>
  );
}
