/** The rules sheet. */
import type { Act } from '../types';

export const intro =
  'The station has lost its commander. Be the last one with crew on board. You have two crew cards and nobody else may see them, so you may say you have anyone you like.';

export const turn = {
  title: 'On your turn, do one thing',
  always: [
    { act: 'income', text: 'Take 1 cell. Nobody can stop it.' },
    { act: 'supply', text: 'Take 2 cells. A quartermaster can stop it.' },
    {
      act: 'airlock',
      text: 'Pay 7 cells. Someone loses a crew member, and nobody can stop it. With 10 cells or more you must do this.',
    },
  ] satisfies { act: Act; text: string }[],
  claim:
    'Or say you have one of these, and do what they do. You can only steal from someone who has cells.',
} as const;

export const sections = [
  {
    title: 'Challenging',
    lines: [
      'Anyone may challenge a claim, also one that is made to stop something.',
      'If it was a bluff, the bluffer loses a crew member and the claim fails. Cells paid for sabotage come back.',
      'If it was true, the challenger loses a crew member. The card that was shown goes back into the deck for a new one, and the turn goes on.',
    ],
  },
  {
    title: 'Stopping',
    lines: [
      'A theft takes only 1 cell from someone who has no more.',
      'Only the one who is hit can stop a theft or sabotage. Anyone can stop a supply drop.',
      'Several players may stop the same supply drop. It only arrives if each of them is caught bluffing.',
      'Stopped sabotage still costs its 3 cells.',
    ],
  },
  {
    title: 'Losing crew',
    lines: [
      'You choose which card you turn over. It stays face up for everyone to see.',
      'Without crew you are out, and your cells go back.',
      'Sabotage can cost you two at once: one for a lost challenge, and one for the sabotage.',
    ],
  },
] as const;

export const twoPlayers = {
  title: 'With two players',
  lines: ['Whoever starts has 1 cell instead of 2.'],
  pick: 'Each of you chooses your first crew member from the five. The second one is dealt.',
} as const;

export const credits = 'Some sounds by Kenney.';
