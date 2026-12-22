/** Whose turn is next, and what events do as they arrive and as a turn starts. */
import type { PlayerId } from '@mh-tabletop/platform';

import { isGreen, rules } from './events';
import { deal, gain, shotAt } from './hits';
import { log } from './log';
import { next, others, person, standing, threeWay } from './state';
import type { EventId, Events, ShootoutState, Step } from './types';

/** Who a round starts with: the sheriff, or with three the deputy, or whoever is next. */
export function starterOf(s: ShootoutState): PlayerId {
  const role = threeWay(s) ? 'deputy' : 'sheriff';
  const first = s.players.find((id) => person(s, id).role === role);
  if (first === undefined) throw new Error(`no ${role}`);
  const [starter] = person(s, first).out ? others(s, first) : [first];
  if (starter === undefined) throw new Error('nobody left to play');
  return starter;
}

/** Whether an event brings someone who is out back for their turn. */
const wakes = (s: ShootoutState, id: PlayerId) =>
  rules(s, 'ghost-town') || (rules(s, 'back-from-grave') && s.fell[0] === id);

/** Who plays after this turn. */
export function nextPlayer(s: ShootoutState, { left }: Events): PlayerId {
  return left.find((id) => !person(s, id).out || wakes(s, id)) ?? starterOf(s);
}

/** Passes the turn to the next seat, or starts another round. */
export function passTurn(s: ShootoutState): void {
  if (s.events === null) {
    const [player] = others(s, s.turn.player);
    if (player === undefined) throw new Error('nobody left to play');
    next(s, { t: 'begin', player });
    return;
  }
  const [player, ...left] = s.events.left;
  if (player === undefined) {
    startRound(s, s.events);
    return;
  }
  s.events.left = left;
  if (person(s, player).out) {
    if (!wakes(s, player)) return;
    wake(s, player);
  }
  next(s, { t: 'begin', player });
}

/** Brings someone who is out back: for good, or as a ghost for one turn. */
function wake(s: ShootoutState, id: PlayerId): void {
  const p = person(s, id);
  p.out = false;
  if (rules(s, 'ghost-town')) {
    p.ghost = true;
    log(s, 'haunts', id);
    return;
  }
  p.lives = 2;
  log(s, 'returns', id, { count: 2 });
  deal(s, id, 2);
}

function startRound(s: ShootoutState, events: Events): void {
  const starter = starterOf(s);
  const [event, ...coming] = events.coming;
  if (event !== undefined) {
    events.now = event;
    events.coming = coming;
  }
  const at = s.players.indexOf(starter);
  const seats = [...s.players.slice(at), ...s.players.slice(0, at)];
  events.left = rules(s, 'gold-fever')
    ? [starter, ...seats.slice(1).toReversed()]
    : seats;
  if (event === undefined) return;
  // What was laid on that turn can be used now that it is over.
  s.turn = { ...s.turn, over: true, laid: [] };
  delete s.turn.suit;
  log(s, 'arrives', starter, { event });
  arrive(s, event, starter);
}

/** What an event does once, as it arrives. */
function arrive(s: ShootoutState, event: EventId, starter: PlayerId): void {
  const round = [starter, ...others(s, starter)];
  switch (event) {
    case 'gang':
      next(
        s,
        ...round
          .filter((id) => person(s, id).table.some(isGreen))
          .map((player): Step => ({ t: 'shed', player })),
      );
      return;
    case 'doctor': {
      const fewest = Math.min(...standing(s).map((id) => person(s, id).lives));
      for (const id of round) if (person(s, id).lives === fewest) gain(s, id);
      return;
    }
    case 'who-flinches':
      next(s, { ...shotAt(s, starter, null, 1), flinch: true });
      return;
    default:
      return;
  }
}

/** Whom a player could give a life to. */
export const needy = (s: ShootoutState, id: PlayerId): PlayerId[] =>
  person(s, id).lives > 1
    ? others(s, id).filter((other) => person(s, other).lives < person(s, other).maxLives)
    : [];

/** What an event does before anything else on a turn. */
export function openingOf(s: ShootoutState, player: PlayerId): Step[] {
  switch (s.events?.now) {
    case 'twelve':
      return [{ t: 'hurt', player, lives: 1, by: null }];
    case 'full-hand':
      return person(s, player).hand.map(() => shotAt(s, player, null, 1));
    case 'blood-brothers':
      return [{ t: 'give-life', player }];
    case 'fresh-start':
      return [{ t: 'become', player }];
    default:
      return [];
  }
}
