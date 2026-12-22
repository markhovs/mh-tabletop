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

const name = (role: Role) => roles[role].name.toLowerCase();

/** What each is after in the game for three, where everyone's role is known and nobody is sheriff. */
export const goalsOfThree: Record<Exclude<Role, 'sheriff'>, string> = {
  deputy: `Put out the ${name('renegade')} yourself to win at once. If someone else does, be the last one standing.`,
  renegade: `Put out the ${name('outlaw')} yourself to win at once. If someone else does, be the last one standing.`,
  outlaw: `Put out the ${name('deputy')} yourself to win at once. If someone else does, be the last one standing.`,
};

/** What a role is after, in a game for three or any other. */
export const goalOf = (role: Role, three: boolean) =>
  three && role !== 'sheriff' ? goalsOfThree[role] : roles[role].goal;

/** How many of each role are dealt, by the number of players. Three and eight come with Cowtown. */
export const deal: Record<3 | 4 | 5 | 6 | 7 | 8, Record<Role, number>> = {
  3: { sheriff: 0, renegade: 1, outlaw: 1, deputy: 1 },
  4: { sheriff: 1, renegade: 1, outlaw: 2, deputy: 0 },
  5: { sheriff: 1, renegade: 1, outlaw: 2, deputy: 1 },
  6: { sheriff: 1, renegade: 1, outlaw: 3, deputy: 1 },
  7: { sheriff: 1, renegade: 1, outlaw: 3, deputy: 2 },
  8: { sheriff: 1, renegade: 2, outlaw: 3, deputy: 2 },
};
