import type { Act, Character } from '../types';

interface About {
  name: string;
  colour: string;
  /** What they do on their turn, and what they stop, for the card. */
  does: string;
  stops: string;
}

export const crew: Readonly<Record<Character, About>> = {
  quartermaster: {
    name: 'Quartermaster',
    colour: '#ffb23e',
    does: 'Takes 3 cells.',
    stops: 'Stops a supply drop.',
  },
  saboteur: {
    name: 'Saboteur',
    colour: '#ff4a5c',
    does: 'Pays 3 cells: someone loses one crew.',
    stops: '',
  },
  smuggler: {
    name: 'Smuggler',
    colour: '#4ab4ff',
    does: 'Takes 2 cells from someone.',
    stops: 'Stops stealing.',
  },
  envoy: {
    name: 'Envoy',
    colour: '#58ee9c',
    does: 'Swaps crew with the deck.',
    stops: 'Stops stealing.',
  },
  engineer: {
    name: 'Engineer',
    colour: '#b08cff',
    does: '',
    stops: 'Stops sabotage.',
  },
};

/** What can be done on a turn, on its button. */
export const actions: Readonly<Record<Act, { name: string; text: string }>> = {
  income: { name: 'Income', text: 'Take 1 cell' },
  supply: { name: 'Supply drop', text: 'Take 2 cells' },
  tax: { name: 'Tax', text: 'Take 3 cells' },
  steal: { name: 'Steal', text: 'Take 2 from someone' },
  exchange: { name: 'Exchange', text: 'Swap with the deck' },
  sabotage: { name: 'Sabotage', text: 'Pay 3: they lose one' },
  airlock: { name: 'Airlock', text: 'Pay 7: they lose one, for certain' },
};
