/**
 * What a scene sounds like: the same cues the eye follows, heard. It only
 * reads the cues, so it never tells more than can be seen.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import { kindOf } from '../../deck';
import type { CardKind, EventId, ShootoutView } from '../../types';
import { type Act, type Cue, FLIGHT_TIME, type Spot } from '../script';
import { type HeardKind, heardAs, isSaving, type SavingKind } from './signatures';

/** Sounds that need no more than where they come from. */
export type Plain =
  | 'dealt'
  | 'whoosh'
  | 'down'
  | 'whiz'
  | 'thud'
  /** One long burst of the gatling. */
  | 'gatling'
  /** Someone gains a life. */
  | 'life'
  /** Someone has another's ability. */
  | 'borrow'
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
  /** The deck is shuffled for a new game. */
  | 'shuffle'
  /** The turn comes to you. */
  | 'chime'
  /** How a game ends, by the side that won. */
  | 'law'
  | 'outlaws'
  | 'renegade';

export type Note =
  | { at: number; sound: Plain; who: PlayerId | null }
  /** Which weapon fires; without one, the one everyone starts with. */
  | { at: number; sound: 'shot'; who: PlayerId; gun: CardKind | null }
  /** A card is played, with a sound of its own. */
  | { at: number; sound: 'card'; who: PlayerId | null; kind: HeardKind }
  /** A new event is held up. */
  | { at: number; sound: 'arrival'; who: null; event: EventId }
  /** Something in front of them stops the bullet. */
  | { at: number; sound: 'saved'; who: PlayerId; kind: SavingKind };

/** Whose spot it is, to hear it from their side of the table. */
const ownerOf = (spot: Spot): PlayerId | null =>
  typeof spot === 'string' ? null : 'hand' in spot ? spot.hand : spot.table;

/** A card reaches the table: as itself if it is played, or just a card. */
function landed({ card, to, how }: Extract<Act, { do: 'fly' }>, at: number): Note {
  const who = ownerOf(to);
  const kind = card === null || how === undefined ? null : kindOf(card);
  return kind !== null && how !== undefined && heardAs(kind, how)
    ? { at, sound: 'card', who, kind }
    : { at, sound: 'down', who };
}

/** How long a new event takes to turn its face up, in ms. */
const TURNS_UP = 100;

function heard(act: Act, at: number): Note[] {
  switch (act.do) {
    case 'fly': {
      const thrown = typeof act.from === 'object';
      const lands = typeof act.to === 'string' || 'table' in act.to;
      return [
        { at, sound: thrown ? 'whoosh' : 'dealt', who: ownerOf(act.from) },
        ...(lands ? [landed(act, at + FLIGHT_TIME)] : []),
      ];
    }
    case 'show':
      return [{ at, sound: 'down', who: null }];
    case 'shoot':
      // One burst is heard for all the shots of a crank.
      if (act.round === 0) return [{ at, sound: 'gatling', who: act.by }];
      if (act.round !== undefined) return [];
      return [{ at, sound: 'shot', who: act.by, gun: act.gun }];
    case 'dodge':
      if (act.bare) return [{ at, sound: 'whoosh', who: act.who }];
      return isSaving(act.with)
        ? [{ at, sound: 'saved', who: act.who, kind: act.with }]
        : [{ at, sound: 'whiz', who: act.who }];
    case 'hit':
      return [{ at, sound: 'thud', who: act.who }];
    case 'spend':
      return [{ at, sound: 'tink', who: act.who }];
    case 'borrow':
      return [{ at, sound: 'borrow', who: act.who }];
    case 'heal':
      return [{ at, sound: 'life', who: act.who }];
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
    case 'arrive':
      return [{ at: at + TURNS_UP, sound: 'arrival', event: act.event, who: null }];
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

/** How long the doors swing before the cards are shuffled, in ms. */
const SHUFFLE = 500;

/** Every sound of a scene, in the order they begin; a game opens with the doors. */
export function score(cues: readonly Cue[]): Note[] {
  const notes = cues.flatMap(({ at, act }) => heard(act, at));
  const opens = cues.some(({ act }) => act.do === 'nail');
  return [
    ...(opens
      ? [
          { at: 0, sound: 'door', who: null } as const,
          { at: SHUFFLE, sound: 'shuffle', who: null } as const,
        ]
      : []),
    ...notes,
  ].sort((a, b) => a.at - b.at);
}
