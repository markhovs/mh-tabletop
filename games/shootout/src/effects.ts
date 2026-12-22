/**
 * What every card does when it is played. A new kind of card needs an entry
 * here; its name, text and copies are in `content/cards.ts`.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import { countsAs, dodgesNeeded, hasOnTable, is, shotLimit, touches } from './abilities';
import { cards } from './content/cards';
import { kindOf, takeFromDeck } from './deck';
import { distance, inReach } from './distance';
import { rules } from './events';
import { deal, drink, gain, lose, removeFrom, shotAt, takeFromHand } from './hits';
import { log } from './log';
import { next, others, person, standing } from './state';
import type { CardId, CardKind, Refusal, ShootoutState, Step } from './types';

/** Nobody; another player; any player, its player too; or a card of another player's. */
type Aim = 'nobody' | 'player' | 'anyone' | 'card';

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
  : A extends 'card'
    ? { target: PlayerId; take: CardId | 'hand' }
    : { target: PlayerId };

const effect = <A extends Aim>(it: Effect<A>) => it;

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
    // Cards used from the table wait for their player's next turn.
    if (cards[kindOf(card)].use !== undefined) s.turn.laid.push(card);
    onlyOne(s, player, card);
  },
});

/** For whoever has that ability: every other card in play of the name of the one just put there is discarded. */
function onlyOne(s: ShootoutState, player: PlayerId, card: CardId): void {
  if (!is(s, player, 'one-only')) return;
  for (const id of s.players) {
    for (const twin of person(s, id).table.filter(
      (c) => c !== card && kindOf(c) === kindOf(card),
    )) {
      lose(s, player, id, twin);
    }
  }
}

/**
 * A shot that isn't a shot card: one dodge escapes it whoever fires, and it
 * isn't the turn's shot. `reaches` says who it can hit.
 */
const blast = (
  reaches: (s: ShootoutState, player: PlayerId, target: PlayerId) => boolean,
) =>
  effect({
    aim: 'player',
    refuses: (s, player, { target }) =>
      reaches(s, player, target) ? null : 'out_of_reach',
    act(s, player, { target }) {
      next(s, shotAt(s, target, player, 1));
    },
  });

const oneAway = (s: ShootoutState, player: PlayerId, target: PlayerId) =>
  distance(s, player, target) <= 1;
const anywhere = () => true;

/** Takes a card of another player's into its player's hand. */
function take(
  s: ShootoutState,
  player: PlayerId,
  { target, take }: { target: PlayerId; take: CardId | 'hand' },
): void {
  if (take === 'hand') {
    takeFromHand(s, player, target);
    return;
  }
  removeFrom(s, target, take);
  person(s, player).hand.push(take);
  log(s, 'takes', player, { target, card: take });
}

/** Whether a player has any card left that a brawl could make them lose. */
const hasCards = (s: ShootoutState, id: PlayerId) => {
  const { hand, table } = person(s, id);
  return hand.length + table.length > 0;
};

/** Turns up a card for each player, for everyone to take one, starting with `player`. */
export function openStore(s: ShootoutState, player: PlayerId): void {
  const rest = others(s, player);
  const offer = takeFromDeck(s, rest.length + 1);
  next(s, { t: 'pick', player, cards: offer, next: rest });
}

const drop = effect({
  aim: 'card',
  act: (s, player, { target, take }) => lose(s, player, target, take),
});

/** Everyone else a card reaches. */
const reached = (s: ShootoutState, player: PlayerId, card: CardId) =>
  others(s, player).filter((id) => touches(s, player, card, id));

const gatling = effect({
  aim: 'nobody',
  act(s, player, _, card) {
    next(s, ...reached(s, player, card).map((id) => shotAt(s, id, player, 1)));
  },
});

const shot = effect({
  aim: 'player',
  refuses(s, player, { target }) {
    if (!inReach(s, player, target)) return 'out_of_reach';
    return s.turn.shots >= shotLimit(s, player) ? 'shot_already' : null;
  },
  act(s, player, { target }) {
    s.turn.shots += 1;
    next(s, shotAt(s, target, player, dodgesNeeded(s, player)));
  },
});

/** A shot at a card in front of someone, however far: not the turn's shot. */
const ricochet = effect({
  aim: 'card',
  refuses: (_, __, { take }) => (take === 'hand' ? 'nothing_to_take' : null),
  act(s, player, { target, take }) {
    next(s, { ...shotAt(s, target, player, dodgesNeeded(s, player)), at: take });
  },
});

/** Two shots fired together: not the turn's shot, and it always takes two dodges. */
const steady = effect({
  aim: 'player',
  refuses: (s, player, { target }) =>
    inReach(s, player, target) ? null : 'out_of_reach',
  act: (s, player, { target }) => next(s, shotAt(s, target, player, 2)),
});

const effects = {
  shot,
  beer: effect({
    aim: 'nobody',
    act(s, player) {
      drink(s, player);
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
  store: effect({ aim: 'nobody', act: (s, player) => openStore(s, player) }),
  steal: effect({
    aim: 'card',
    refuses: (s, player, { target }) =>
      distance(s, player, target) > 1 ? 'out_of_reach' : null,
    act: take,
  }),
  drop,
  gatling,
  ambush: effect({
    aim: 'nobody',
    act(s, player, _, card) {
      next(
        s,
        ...reached(s, player, card).map(
          (id): Step => ({ t: 'ambush', player: id, by: player }),
        ),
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
    act(s, player, { target }, card) {
      person(s, target).table.push(card);
      onlyOne(s, player, card);
    },
  }),
  repeater: lieDown,
  range2: lieDown,
  range3: lieDown,
  range4: lieDown,
  range5: lieDown,
  binoculars: lieDown,
  hideout: lieDown,
  punch: blast(oneAway),
  'long-shot': blast(anywhere),
  'honky-tonk': effect({ aim: 'card', act: take }),
  tequila: effect({ aim: 'anyone', act: (s, _, { target }) => gain(s, target) }),
  whisky: effect({
    aim: 'nobody',
    act(s, player) {
      gain(s, player);
      gain(s, player);
    },
  }),
  brawl: effect({
    aim: 'nobody',
    act(s, player, _, card) {
      const losing = reached(s, player, card).filter((id) => hasCards(s, id));
      next(s, ...losing.map((target): Step => ({ t: 'brawl', player, target })));
    },
  }),
  bible: lieDown,
  'iron-plate': lieDown,
  sombrero: lieDown,
  'ten-gallon-hat': lieDown,
  'buffalo-rifle': lieDown,
  'can-can': lieDown,
  canteen: lieDown,
  'covered-wagon': lieDown,
  derringer: lieDown,
  howitzer: lieDown,
  knife: lieDown,
  pepperbox: lieDown,
  'mail-rider': lieDown,
} satisfies Record<Exclude<CardKind, 'dodge' | 'sidestep'>, unknown>;

/** What the cards that lie down do when their player uses them on their turn. */
const uses = {
  'buffalo-rifle': blast(anywhere),
  'can-can': drop,
  canteen: effect({ aim: 'nobody', act: (s, player) => gain(s, player) }),
  'covered-wagon': effect({ aim: 'card', act: take }),
  derringer: effect({
    aim: 'player',
    refuses: (s, player, { target }) =>
      oneAway(s, player, target) ? null : 'out_of_reach',
    act(s, player, { target }) {
      deal(s, player, 1);
      next(s, shotAt(s, target, player, 1));
    },
  }),
  howitzer: gatling,
  knife: blast(oneAway),
  pepperbox: blast(inReach),
  'mail-rider': effect({ aim: 'nobody', act: (s, player) => void deal(s, player, 3) }),
};

/** What a card on the table does when its player uses it on their turn, or `null`. */
export function effectOfUse(card: CardId) {
  const kind = kindOf(card);
  return Object.hasOwn(uses, kind) ? uses[kind as keyof typeof uses] : null;
}

/** What a card does for this player, or `null` for one that is never played first. */
export function effectOf(s: ShootoutState, player: PlayerId, card: CardId) {
  const kind = kindOf(card);
  if (kind === 'sidestep') return null;
  if (kind !== 'dodge') return effects[kind];
  return countsAs(s, player, card, 'shot') ? effects.shot : null;
}

interface Aimed {
  card: CardId;
  target?: PlayerId | undefined;
  take?: CardId | 'hand' | undefined;
  pay?: CardId | undefined;
}

type AnyEffect = ReturnType<typeof effectOf> | ReturnType<typeof effectOfUse>;

/** Why a card can't be played like this, or the function that plays it. */
export function aimed(s: ShootoutState, player: PlayerId, aim: Aimed) {
  const usual = effectOf(s, player, aim.card);
  if (usual !== effects.shot) return aimWith(usual, s, player, aim);
  if (aim.take !== undefined && rules(s, 'ricochet')) {
    return aimWith(ricochet, s, player, aim);
  }
  // Only two shots at once are paid for with another card.
  return aimWith(aim.pay === undefined ? usual : steady, s, player, aim);
}

/** Why a card on the table can't be used like this, or the function that uses it. */
export const aimedUse = (s: ShootoutState, player: PlayerId, aim: Aimed) =>
  aimWith(effectOfUse(aim.card), s, player, aim);

function aimWith(
  it: AnyEffect,
  s: ShootoutState,
  player: PlayerId,
  { card, target, take, pay }: Aimed,
): Refusal | (() => void) {
  if (it === null) return 'not_now';
  if (it.aim === 'nobody') {
    if (target !== undefined || take !== undefined) return 'needless_target';
    return it.refuses?.(s, player, null, card) ?? (() => it.act(s, player, null, card));
  }
  const around = it.aim === 'anyone' ? standing(s) : others(s, player);
  if (target === undefined || !around.includes(target)) return 'no_target';
  // Two shots at once hit someone if either of them can.
  const shots = it === steady && pay !== undefined ? [card, pay] : [card];
  if (!shots.some((shot) => touches(s, player, shot, target))) return 'unaffected';
  if (it.aim === 'player' || it.aim === 'anyone') {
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
