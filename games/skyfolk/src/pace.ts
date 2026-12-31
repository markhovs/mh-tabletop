import type { Happening, SkyfolkState } from './types';

/**
 * How long the table takes to show what happens, in ms. The rules know it
 * because the clock of the next step starts at once: what is shown first must
 * not take from the time to think.
 */
export const PACE = {
  laid: 900,
  /** Who goes first, or that some throw again for it. */
  first: 2_200,
  tied: 1_800,
  /** A piece drops from above. */
  built: 620,
  turn: 600,
  /** The dice roll, lie there, and leave while the gardens already give. */
  dice: { rolls: 1_150, lies: 620 },
  /** Thunder before the storm wakes. */
  seven: 1_300,
  /** Something flies from one place to another; with it a new number shows. */
  flight: 1_200,
  harvest: 1_550,
  nothing: 900,
  storm: 1_500,
  /** An airship flies to another place. */
  sail: 1_300,
  /** The clouds open, and the garden behind them rises. */
  found: 1_900,
  card: 1_700,
  prize: 1_700,
  /** The raiders' fleet flies on, for each place. */
  prowl: 480,
  /** A moment more to see where it is now. */
  settles: 250,
  /** Who the raiders met, and how strong both were. */
  raid: 2_300,
  /** The die for the raiders rolls, and what came of it. */
  attack: 3_400,
  /** Another step of a wonder rises. */
  raised: 1_800,
} as const;

export function lengthOf(what: Happening): number {
  switch (what.type) {
    case 'laid':
      return PACE.laid;
    case 'first':
      return PACE.first;
    case 'tied':
      return PACE.tied;
    case 'threw':
      return PACE.dice.rolls + PACE.dice.lies;
    case 'placed':
    case 'harbour':
    case 'built':
      return PACE.built;
    case 'turn':
      return PACE.turn;
    case 'rolled': {
      const { rolls, lies } = PACE.dice;
      return rolls + lies + (what.dice[0] + what.dice[1] === 7 ? PACE.seven : 0);
    }
    case 'harvest':
      return Object.keys(what.got).length > 0 ? PACE.harvest : PACE.nothing;
    case 'took':
      return what.gift.kind === 'card' ? PACE.card : PACE.flight + 100;
    case 'village':
      return what.kite ? PACE.flight + 100 : PACE.nothing;
    case 'kites':
      return what.from.length > 0 ? PACE.harvest : PACE.nothing;
    case 'goods':
    case 'returned':
    case 'stolen':
    case 'windfall':
    case 'traded':
      return PACE.flight + 100;
    case 'gathered':
      return Object.keys(what.from).length > 0 ? PACE.harvest : PACE.nothing;
    case 'storm':
    case 'raider':
      return PACE.storm;
    case 'sailed':
      return PACE.sail;
    case 'found':
      return PACE.found;
    case 'shore':
      return PACE.prize;
    case 'prowled':
      return what.way === null ? PACE.storm : PACE.prowl * what.way.length + PACE.settles;
    case 'raided':
      return PACE.raid;
    case 'attacked':
      return PACE.attack;
    case 'freed':
    case 'claimed':
      return PACE.prize;
    case 'raised':
      return PACE.raised;
    case 'armed':
      return PACE.storm;
    case 'bought':
    case 'played':
      return PACE.card;
    case 'route':
    case 'circle':
      return PACE.prize;
    case 'won':
      return 300;
  }
}

export const lengthOfAll = (all: readonly Happening[]): number =>
  all.reduce((sum, what) => sum + lengthOf(what), 0);

/** Tells a step apart from the next: the clock is for a whole turn, and for each thing that interrupts it. */
export const stepKey = ({ turns, step }: Pick<SkyfolkState, 'turns' | 'step'>): string =>
  [
    turns,
    step.kind,
    'placed' in step ? step.placed : '',
    'round' in step ? step.round : '',
    step.kind === 'harbour' ? step.left : '',
    // Goods for driving raiders off come before those of the golden gardens.
    step.kind === 'golden' && step.dice !== undefined,
  ].join('.');
