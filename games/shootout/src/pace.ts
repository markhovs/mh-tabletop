import type { LogEntry } from './types';

/*
 * How long something is held up in the middle of the table to be read. The
 * rules know it because the clock of the next step starts at once: a card that
 * is shown first must not take from the time to answer.
 */

/** A card, in ms: to see which it is, and what it is for. */
export const SHOW_TIME = 1900;
/** A new event, in ms, until it is laid down again. */
export const ARRIVAL_TIME = 3400;

/** How long these are held up one after the other, in ms. */
export const heldUp = (entries: readonly LogEntry[]): number =>
  entries.reduce((sum, { what, card, event }) => {
    if (what === 'arrives') return sum + (event === undefined ? 0 : ARRIVAL_TIME);
    const shown = what === 'shows' || what === 'flips' || what === 'guesses';
    return sum + (shown && card !== undefined ? SHOW_TIME : 0);
  }, 0);
