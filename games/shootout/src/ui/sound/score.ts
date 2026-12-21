/**
 * What a scene sounds like: the same cues the eye follows, heard. It only
 * reads the cues, so it never tells more than can be seen.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import type { CardKind } from '../../types';
import { type Act, type Cue, FLIGHT_TIME, type Spot } from '../script';

/** Sounds that need no more than where they come from. */
export type Plain =
  | 'dealt'
  | 'whoosh'
  | 'down'
  | 'whiz'
  | 'thud'
  | 'clink'
  | 'fuse'
  | 'blast'
  | 'bell'
  | 'duel'
  | 'shut'
  | 'held'
  | 'open'
  | 'nail'
  | 'star';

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
      return [{ at, sound: 'whiz', who: act.who }];
    case 'hit':
      return [{ at, sound: 'thud', who: act.who }];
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

/** Every sound of a scene, in the order they begin. */
export const score = (cues: readonly Cue[]): Note[] =>
  cues.flatMap(({ at, act }) => heard(act, at)).sort((a, b) => a.at - b.at);
