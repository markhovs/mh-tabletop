import { RULES } from './content/acts';
import type { Happening } from './types';

/**
 * How long the table takes to show what happens, in ms. The rules know it
 * because the clock of the next question starts at once: what is shown first
 * must not take from the time to answer.
 */
export const PACE = {
  dealt: 1300,
  /** One cell on its way, and how long after it the next one leaves. */
  cell: 620,
  nextCell: 95,
  /** A beam from a player to the table, then the hologram stands up in it. */
  beam: 320,
  rise: 780,
  /** Something is announced that needs no hologram. */
  call: 750,
  /** The light goes over a hologram, to see whether it is true. */
  scan: 1180,
  /** It becomes solid, and leaves; the card is swapped for another meanwhile. */
  solid: 1300,
  swap: 720,
  /** It breaks up. */
  tear: 1200,
  stopped: 1500,
  /** A sabotage: the fuse, then the blast. */
  fuse: 1150,
  blast: 900,
  /** A lost card comes to the middle, stays, is crossed out, and goes back. */
  show: 900,
  cross: 620,
  back: 390,
  /** The airlock: it comes, the card goes in front of it, it opens, sucks, shuts, leaves. */
  hatch: { come: 500, card: 1050, open: 560, suck: 1050, shut: 240, still: 650, go: 330 },
  /** Someone leaves in a pod. */
  pod: 2050,
  breath: 300,
} as const;

/** Never more cells in the air than this, however many change hands. */
export const MOST_FLYING = 7;

export const flightOf = (cells: number): number =>
  cells === 0 ? 0 : PACE.cell + PACE.nextCell * Math.min(cells, MOST_FLYING);

const airlock = Object.values(PACE.hatch).reduce((sum, ms) => sum + ms, 0);
const loss = PACE.show + PACE.cross + PACE.back;

export function lengthOf(what: Happening): number {
  switch (what.type) {
    case 'dealt':
      return PACE.dealt;
    case 'act':
      return (
        flightOf(what.paid) +
        (RULES[what.act].who === null ? PACE.call : PACE.beam + PACE.rise)
      );
    case 'challenge':
      return 900;
    case 'proof':
      return PACE.scan + (what.shown ? PACE.solid + PACE.swap : PACE.tear);
    case 'block':
      return PACE.beam + PACE.rise;
    case 'blocked':
      return PACE.stopped;
    case 'refund':
    case 'gain':
    case 'stolen':
      return flightOf(what.cells) + PACE.breath;
    case 'draw':
    case 'exchanged':
      return PACE.swap;
    case 'lost':
      if (what.why === 'airlock') return airlock;
      return loss + (what.why === 'sabotage' ? PACE.fuse + PACE.blast : 0);
    case 'out':
      return flightOf(what.cells) + PACE.pod;
    case 'won':
      return PACE.breath;
  }
}

export const lengthOfAll = (all: readonly Happening[]): number =>
  all.reduce((sum, what) => sum + lengthOf(what), 0);
