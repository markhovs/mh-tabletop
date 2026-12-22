/**
 * What a scene sounds like: the same cues the eye follows, heard. It only
 * reads the cues, so it never tells more than can be seen.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import type { CardKind, ShootoutView } from '../../types';
import { type Act, type Cue, FLIGHT_TIME, type Spot } from '../script';

/** Sounds that need no more than where they come from. */
export type Plain =
  | 'dealt'
  | 'whoosh'
  | 'down'
  | 'whiz'
  | 'thud'
  | 'clink'
  /** A spent bullet drops on the floor. */
  | 'tink'
  | 'fuse'
  | 'blast'
  | 'bell'
  | 'duel'
  | 'shut'
  | 'held'
  | 'open'
  | 'nail'
  | 'star'
  /** The saloon's swinging doors, as a game opens. */
  | 'door'
  /** The turn comes to you. */
  | 'chime'
  /** How a game ends, by the side that won. */
  | 'law'
  | 'outlaws'
  | 'renegade';

export type Note =
  | { at: number; sound: Plain; who: PlayerId | null }
  /** Which weapon fires; without one, the one everyone starts with. */
  | { at: number; sound: 'shot'; who: PlayerId; gun: CardKind | null };

/** Whose spot it is, to hear it from their side of the table. */
const ownerOf = (spot: Spot): PlayerId | null =>
  typeof spot === 'string' ? null : 'hand' in spot ? spot.hand : spot.table;

function heard(act: Act, at: number): Note[] {
  switch (act.do) {
    case 'fly': {
      const thrown = typeof act.from === 'object';
      const lands = typeof act.to === 'string' || 'table' in act.to;
      return [
        { at, sound: thrown ? 'whoosh' : 'dealt', who: ownerOf(act.from) },
        ...(lands
          ? [{ at: at + FLIGHT_TIME, sound: 'down', who: ownerOf(act.to) } as const]
          : []),
      ];
    }
    case 'show':
      return [{ at, sound: 'down', who: null }];
    case 'shoot':
      return [{ at, sound: 'shot', who: act.by, gun: act.gun }];
    case 'dodge':
      return [{ at, sound: act.bare ? 'whoosh' : 'whiz', who: act.who }];
    case 'hit':
      return [{ at, sound: 'thud', who: act.who }];
    case 'spend':
      return [{ at, sound: 'tink', who: act.who }];
    case 'borrow':
      return [{ at, sound: 'star', who: act.who }];
    case 'heal':
      return [{ at, sound: 'clink', who: act.who }];
    case 'blast':
      return [{ at, sound: 'blast', who: act.who }];
    case 'fuse':
      return [{ at, sound: 'fuse', who: act.who }];
    case 'out':
      return [{ at, sound: 'bell', who: act.who }];
    case 'duel':
      return [{ at, sound: 'duel', who: act.by }];
    case 'bars':
      return [{ at, sound: act.how, who: act.who }];
    case 'nail':
      return [{ at, sound: 'nail', who: act.who }];
    case 'star':
      return [{ at, sound: 'star', who: act.who }];
    case 'role':
      return [];
  }
}

/** After the last blow of a game, a breath before its tune. */
const BEFORE_THE_END = 400;

/**
 * What is heard as the game moves from `before` to `now`, besides the scene:
 * the tune of the side that won, or a chime when the turn comes to you.
 * Either waits until `after` ms, when the scene is over.
 */
export function changes(before: ShootoutView, now: ShootoutView, after: number): Note[] {
  if (before.won === null && now.won !== null) {
    return [{ at: after + BEFORE_THE_END, sound: now.won.side, who: null }];
  }
  const yours = (view: ShootoutView) =>
    view.you !== null && view.turn.player === view.you;
  return now.won === null && yours(now) && !yours(before)
    ? [{ at: after, sound: 'chime', who: null }]
    : [];
}

/** Every sound of a scene, in the order they begin; a game opens with the doors. */
export function score(cues: readonly Cue[]): Note[] {
  const notes = cues.flatMap(({ at, act }) => heard(act, at));
  const opens = cues.some(({ act }) => act.do === 'nail');
  return [
    ...(opens ? [{ at: 0, sound: 'door', who: null } as const] : []),
    ...notes,
  ].sort((a, b) => a.at - b.at);
}
