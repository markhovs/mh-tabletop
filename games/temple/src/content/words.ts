import type { Chamber, Ending, Role } from '../types';

const all = new Intl.ListFormat('en-GB');

export const chambers: Record<Chamber, string> = {
  gold: 'Gold',
  fire: 'Fire',
  empty: 'Empty',
};

/** Everything the table says. */
export const words = {
  you: 'You',
  key: 'The key',
  round: (round: number) => `Round ${round}`,
  roundOf: (round: number, rounds: number) => `Round ${round} of ${rounds}`,
  roundOver: (round: number) => `Round ${round} is over`,
  dealt: (round: number, each: number) => `Round ${round}: ${each} chambers each`,
  found: (what: 'gold' | 'fire', found: number, total: number) =>
    `${chambers[what]} found: ${found} of ${total}`,
  openingsLeft: (left: number) =>
    left === 1 ? '1 opening left this round' : `${left} openings left this round`,

  hasKey: (name: string) => `${name} has the key`,
  yourKey: 'You have the key. Open a chamber',
  yourKeyFirst: 'You have the key. Choose a player',
  /** `names` are the others who still look at what they have. */
  looking: (names: readonly string[]) =>
    names.length > 3
      ? `${names.length} players are still looking`
      : `${all.format(names)} ${names.length === 1 ? 'is' : 'are'} still looking`,

  chambersOf: (name: string) => `${name}’s chambers`,
  closed: 'Closed chamber',
  open: (door: number) => `Open chamber ${door}`,
  choose: (name: string) => `Choose ${name}`,
  tapOne: 'Tap one to open it.',

  youOpen: (whose: string) => `You open ${whose}’s chamber`,
  opensYours: (who: string) => `${who} opens your chamber`,
  opens: (who: string, whose: string) => `${who} opens ${whose}’s chamber`,
  tense: 'This could end it…',
  revealed: { gold: 'Gold!', fire: 'Fire!', empty: 'Empty' } satisfies Record<
    Chamber,
    string
  >,

  youHave: 'You have',
  have: { gold: 'gold', fire: 'fire', empty: 'empty' } satisfies Record<Chamber, string>,
  yourChambers: 'Your chambers',
  lookNow:
    'Look now. Once they close they are mixed, and even you won’t know which is which.',
  ready: 'Ready',
  gotIt: 'Got it',
  whoWasWho: 'Who was who',
  won: 'won',
};

/** Your role, as you are told. */
export const roles: Record<
  Role,
  { name: string; many: string; you: string; goal: string }
> = {
  adventurer: {
    name: 'Adventurer',
    many: 'adventurers',
    you: 'You are an adventurer',
    goal: 'Find all the gold before the last torch goes out, and stay out of the fire. Some of the others are guardians.',
  },
  guardian: {
    name: 'Guardian',
    many: 'guardians',
    you: 'You are a guardian',
    goal: 'Protect the temple. Lead them into the fire, or keep them busy until the last torch goes out. Let nobody find out.',
  },
};

/** How a game ends. */
export const endings = {
  title: (side: Role) => `The ${roles[side].many} win`,
  why: {
    gold: 'All the gold is found.',
    fire: 'Every fire trap was opened.',
    time: 'The last torch went out before all the gold was found.',
  } satisfies Record<Ending['why'], string>,
};

export const history = {
  opened: (whose: string, found: Chamber) =>
    `opened ${whose}’s chamber: ${chambers[found].toLowerCase()}`,
  round: (round: number, each: number) =>
    `Round ${round} began, with ${each} chambers each`,
};

export const scoreWords = {
  title: 'Score at this table',
  player: 'Player',
  won: 'Won',
  played: 'Played',
  asGuardian: 'Won as guardian',
  guardian: (won: number, games: number) => (games === 0 ? '–' : `${won} of ${games}`),
  bySide: 'Won by',
  left: 'left',
};
