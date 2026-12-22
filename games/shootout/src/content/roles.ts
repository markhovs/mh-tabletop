import type { Role } from '../types';

/** What each role is called and what it is after. */
export const roles: Record<Role, { name: string; goal: string }> = {
  sheriff: {
    name: 'Sheriff',
    goal: 'Put every outlaw and the renegade out of the game.',
  },
  deputy: {
    name: 'Deputy',
    goal: 'Keep the sheriff alive. You win together.',
  },
  outlaw: {
    name: 'Outlaw',
    goal: 'Get the sheriff. All outlaws win together.',
  },
  renegade: {
    name: 'Renegade',
    goal: 'Be the last one standing: the sheriff has to go last.',
  },
};

/** How many of each role are dealt, by the number of players. Three and eight come with Cowtown. */
export const deal: Record<3 | 4 | 5 | 6 | 7 | 8, Record<Role, number>> = {
  3: { sheriff: 0, renegade: 1, outlaw: 1, deputy: 1 },
  4: { sheriff: 1, renegade: 1, outlaw: 2, deputy: 0 },
  5: { sheriff: 1, renegade: 1, outlaw: 2, deputy: 1 },
  6: { sheriff: 1, renegade: 1, outlaw: 3, deputy: 1 },
  7: { sheriff: 1, renegade: 1, outlaw: 3, deputy: 2 },
  8: { sheriff: 1, renegade: 2, outlaw: 3, deputy: 2 },
};
