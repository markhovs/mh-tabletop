/**
 * What every card does when it is played. A new kind of card needs an entry
 * here; its name, text and copies are in `content/cards.ts`.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import { barrelsOf, countsAs, dodgesNeeded, hasOnTable, shootsFreely } from './abilities';
import { cards } from './content/cards';
import { kindOf, takeFromDeck } from './deck';
import { distance, inReach } from './distance';
import { deal, gain, removeFrom, takeFromHand } from './hits';
import { log } from './log';
import { next, others, person, standing } from './state';
import type { CardId, CardKind, Refusal, ShootoutState, Step } from './types';

/** Nobody; another player; or a card of another player's. */
type Aim = 'nobody' | 'player' | 'card';

interface Effect<A extends Aim = Aim> {
  aim: A;
  /** What else stands in the way, once the aim itself is right. */
  refuses?(
    s: ShootoutState,
    player: PlayerId,
    on: Target<A>,
    card: CardId,
  ): Refusal | null;
  act(s: ShootoutState, player: PlayerId, on: Target<A>, card: CardId): void;
}

type Target<A extends Aim> = A extends 'nobody'
  ? null
  : A extends 'player'
    ? { target: PlayerId }
    : { target: PlayerId; take: CardId | 'hand' };

const effect = <A extends Aim>(it: Effect<A>) => it;

const shotAt = (
  s: ShootoutState,
  player: PlayerId,
  by: PlayerId,
  needs: number,
): Step => ({ t: 'dodge', player, by, needs, barrels: barrelsOf(s, player) });

const lieDown = effect({
  aim: 'nobody',
  refuses(s, player, _, card) {
    const { range } = cards[kindOf(card)];
    return range === undefined && hasOnTable(s, player, kindOf(card)) ? 'have_one' : null;
  },
  act(s, player, _, card) {
    const p = person(s, player);
    const weapon = (c: CardId) => cards[kindOf(c)].range !== undefined;
    if (weapon(card)) {
      // Only one weapon at a time.
      s.discard.push(...p.table.filter(weapon));
      p.table = p.table.filter((c) => !weapon(c));
    }
    p.table.push(card);
  },
});

const shot = effect({
  aim: 'player',
  refuses(s, player, { target }) {
    if (!inReach(s, player, target)) return 'out_of_reach';
    return s.turn.shots > 0 && !shootsFreely(s, player) ? 'shot_already' : null;
  },
  act(s, player, { target }) {
    s.turn.shots += 1;
    next(s, shotAt(s, target, player, dodgesNeeded(s, player)));
  },
});

const effects = {
  shot,
  beer: effect({
    aim: 'nobody',
    act(s, player) {
      if (standing(s).length > 2) gain(s, player);
    },
  }),
  saloon: effect({
    aim: 'nobody',
    act(s, player) {
      for (const id of [player, ...others(s, player)]) gain(s, id);
    },
  }),
  stagecoach: effect({ aim: 'nobody', act: (s, player) => void deal(s, player, 2) }),
  payday: effect({ aim: 'nobody', act: (s, player) => void deal(s, player, 3) }),
  store: effect({
    aim: 'nobody',
    act(s, player) {
      const rest = others(s, player);
      const offer = takeFromDeck(s, rest.length + 1);
      next(s, { t: 'pick', player, cards: offer, next: rest });
    },
  }),
  steal: effect({
    aim: 'card',
    refuses: (s, player, { target }) =>
      distance(s, player, target) > 1 ? 'out_of_reach' : null,
    act(s, player, { target, take }) {
      if (take === 'hand') {
        takeFromHand(s, player, target);
        return;
      }
      removeFrom(s, target, take);
      person(s, player).hand.push(take);
      log(s, 'takes', player, { target, card: take });
    },
  }),
  drop: effect({
    aim: 'card',
    act(s, player, { target, take }) {
      const card = removeFrom(s, target, take);
      if (card === undefined) return;
      s.discard.push(card);
      log(s, 'drops', player, { target, card });
    },
  }),
  gatling: effect({
    aim: 'nobody',
    act(s, player) {
      next(s, ...others(s, player).map((id) => shotAt(s, id, player, 1)));
    },
  }),
  ambush: effect({
    aim: 'nobody',
    act(s, player) {
      next(
        s,
        ...others(s, player).map((id): Step => ({ t: 'ambush', player: id, by: player })),
      );
    },
  }),
  duel: effect({
    aim: 'player',
    act(s, player, { target }) {
      next(s, { t: 'duel', player: target, against: player, starter: player });
    },
  }),
  barrel: lieDown,
  mustang: lieDown,
  scope: lieDown,
  dynamite: lieDown,
  jail: effect({
    aim: 'player',
    refuses(s, _, { target }) {
      if (person(s, target).role === 'sheriff') return 'not_the_sheriff';
      return hasOnTable(s, target, 'jail') ? 'jailed_already' : null;
    },
    act(s, _, { target }, card) {
      person(s, target).table.push(card);
    },
  }),
  repeater: lieDown,
  range2: lieDown,
  range3: lieDown,
  range4: lieDown,
  range5: lieDown,
} satisfies Record<Exclude<CardKind, 'dodge'>, unknown>;

/** What a card does for this player, or `null` for one that is never played first. */
export function effectOf(s: ShootoutState, player: PlayerId, card: CardId) {
  const kind = kindOf(card);
  if (kind !== 'dodge') return effects[kind];
  return countsAs(s, player, card, 'shot') ? effects.shot : null;
}

interface Aimed {
  card: CardId;
  target?: PlayerId | undefined;
  take?: CardId | 'hand' | undefined;
}

/** Why a card can't be played like this, or the function that plays it. */
export function aimed(
  s: ShootoutState,
  player: PlayerId,
  { card, target, take }: Aimed,
): Refusal | (() => void) {
  const it = effectOf(s, player, card);
  if (it === null) return 'not_now';
  if (it.aim === 'nobody') {
    if (target !== undefined || take !== undefined) return 'needless_target';
    return it.refuses?.(s, player, null, card) ?? (() => it.act(s, player, null, card));
  }
  if (target === undefined || !others(s, player).includes(target)) return 'no_target';
  if (it.aim === 'player') {
    if (take !== undefined) return 'needless_target';
    const on = { target };
    return it.refuses?.(s, player, on, card) ?? (() => it.act(s, player, on, card));
  }
  const { hand, table } = person(s, target);
  const there = take === 'hand' ? hand.length > 0 : table.some((c) => c === take);
  if (take === undefined || !there) return 'nothing_to_take';
  const on = { target, take };
  return it.refuses?.(s, player, on, card) ?? (() => it.act(s, player, on, card));
}
