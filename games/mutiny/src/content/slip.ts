import type { Act, Character } from '../types';

interface Line {
  who: Character;
  does: { act: Act; text: string } | null;
  stops: string | null;
}

/** The slip that every player has beside them: all there is to do and to stop. */
export const slip: {
  always: readonly { act: Act; text: string }[];
  crew: readonly Line[];
} = {
  always: [
    { act: 'income', text: 'Take 1 cell' },
    { act: 'supply', text: 'Take 2 cells' },
    { act: 'airlock', text: 'Pay 7, someone loses crew. With 10 or more, you must.' },
  ],
  crew: [
    {
      who: 'quartermaster',
      does: { act: 'tax', text: 'Take 3 cells' },
      stops: 'Supply drop',
    },
    {
      who: 'saboteur',
      does: { act: 'sabotage', text: 'Pay 3, someone loses crew' },
      stops: null,
    },
    {
      who: 'envoy',
      does: { act: 'exchange', text: 'Swap crew with the deck' },
      stops: 'Stealing',
    },
    {
      who: 'smuggler',
      does: { act: 'steal', text: 'Take 2 from someone' },
      stops: 'Stealing',
    },
    { who: 'engineer', does: null, stops: 'Sabotage' },
  ],
};
