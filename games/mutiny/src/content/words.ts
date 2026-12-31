import type { Act, Character, Loss } from '../types';
import { crew } from './crew';

/** How players are spoken of at a table: you, and everyone else by name. */
export interface Names {
  /** Whether you play, and don't only watch. */
  playing: boolean;
  /** "You challenge", or "Ana challenges". */
  does(id: string, you: string, they: string): string;
  /** "you", or "Ana". */
  whom(id: string): string;
}

export const namesFor = (you: string | null, nameOf: (id: string) => string): Names => ({
  playing: you !== null,
  does: (id, mine, theirs) => (id === you ? `You ${mine}` : `${nameOf(id)} ${theirs}`),
  whom: (id) => (id === you ? 'you' : nameOf(id)),
});

export const cells = (count: number) => `${count} ${count === 1 ? 'cell' : 'cells'}`;

/** "Ana", "Ana and Ben", "Ana, Ben and Cy". */
export const list = (names: readonly string[]) =>
  names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

const DOES: Readonly<Record<Act, readonly [you: string, they: string]>> = {
  income: ['take income', 'takes income'],
  supply: ['call a supply drop', 'calls a supply drop'],
  airlock: ['open the airlock for', 'opens the airlock for'],
  tax: ['take 3 cells', 'takes 3 cells'],
  sabotage: ['sabotage', 'sabotages'],
  steal: ['steal from', 'steals from'],
  exchange: ['exchange crew', 'exchanges crew'],
};

/** What someone does, and to whom: "Ana steals from you". */
export function doing(
  { does, whom }: Names,
  { act, by, at }: { act: Act; by: string; at: string | null },
): string {
  const said = does(by, ...DOES[act]);
  return at === null ? said : `${said} ${whom(at)}`;
}

/** What is asked of you. */
export const asks = {
  turn: 'Your turn',
  start: 'You start, with 1 cell',
  tooMany: 'You have 10 cells or more: use the airlock',
  target: (action: string) => `${action}: who?`,
  back: 'Back',
  believe: (name: string) => `Do you believe ${name}?`,
  challenge: 'Challenge',
  whom: 'Whom do you challenge?',
  challengeOne: (name: string) => `Challenge ${name}`,
  letPass: 'Let it pass',
  stop: 'Do you stop it?',
  blockAs: (who: Character) => `Block as ${crew[who].name}`,
  allow: 'Allow it',
  challenged: (name: string) => `${name} challenges you`,
  show: 'Show it',
  dontShow: 'Don’t show it, and lose',
  bluff: 'It was a bluff',
  lose: 'Choose which crew member you lose',
  exchange: 'Exchange',
  keep: (count: number) =>
    `Keep ${count === 1 ? 'one' : 'two'}. The others go back to the deck.`,
  keepIt: 'Keep',
  pick: 'Choose your first crew member',
  pickNote: 'Your second one is dealt from a shared set.',
  pickIt: 'Take',
};

/** What is going on, in a line. */
export const says = {
  turn: (name: string) => `${name}’s turn`,
  starts: (name: string) => `${name} starts, with 1 cell`,
  waiting: (names: readonly string[]) => `Waiting for ${list(names)}`,
  mustShow: (name: string, who: Character) => `${name} must show the ${crew[who].name}`,
  choosesLoss: (name: string) => `${name} chooses which crew member to lose`,
  choosesCrew: (name: string) => `${name} chooses which crew to keep`,
  repaired: 'The sabotage is repaired',
  blocked: 'Blocked',
  true: 'True',
  bluff: 'Bluff',
  pays: (names: Names, by: string, count: number) =>
    `${names.does(by, 'pay', 'pays')} ${cells(count)}`,
  challenges: (names: Names, by: string, of: string) =>
    `${names.does(by, 'challenge', 'challenges')} ${names.whom(of)}`,
  /** On the hologram, where many names would not fit. */
  blocks: (names: readonly string[], you: boolean) => {
    const all = you ? ['You', ...names] : names;
    if (all.length < 3)
      return `${list(all)} ${all.length > 1 || you ? 'block' : 'blocks'}`;
    return you ? `You and ${names.length} others block` : `${names.length} players block`;
  },
  stops: (names: Names, by: string, who: Character) =>
    `${names.does(by, 'block', 'blocks')} as ${crew[who].name}`,
  proves: (names: Names, of: string, who: Character, shown: boolean) =>
    `${shown ? names.does(of, 'show', 'shows') : names.does(of, 'don’t show', 'doesn’t show')} the ${crew[who].name}`,
  dealt: 'Your second crew member is dealt',
  dealtAll: 'The second crew members are dealt',
  swaps: (names: Names, of: string, who: Character) =>
    `${names.does(of, 'swap', 'swaps')} the ${crew[who].name} for a new card`,
  refund: (names: Names, to: string) => `${names.does(to, 'get', 'gets')} the cells back`,
  gains: (names: Names, to: string, count: number) =>
    `${names.does(to, 'get', 'gets')} ${cells(count)}`,
  steals: (names: Names, by: string, from: string, count: number) =>
    `${names.does(by, 'take', 'takes')} ${cells(count)} from ${names.whom(from)}`,
  draws: (names: Names, by: string) => `${names.does(by, 'draw', 'draws')} two cards`,
  returns: (names: Names, by: string) =>
    `${names.does(by, 'return', 'returns')} two cards`,
  hits: (names: Names, of: string) => `Sabotage hits ${names.whom(of)}`,
  loses: (names: Names, of: string, who: Character) =>
    `${names.does(of, 'lose', 'loses')} the ${crew[who].name}`,
  ejected: (who: Character) => `The ${crew[who].name} goes out of the airlock`,
  out: (names: Names, who: string) => `${names.does(who, 'are', 'is')} out of the game`,
};

/** What is on the table and in front of people. */
export const things = {
  hidden: 'Hidden crew',
  lost: (who: Character) => `${crew[who].name}, lost`,
  yours: 'You have this character',
  cells,
  out: 'Out',
  left: 'You left the station',
  choose: (name: string) => `Choose ${name}`,
  crewOf: (name: string) => `${name}’s crew`,
  yourCrew: 'Your crew',
};

export const slipWords = {
  open: 'Actions',
  always: 'Always available',
  character: 'Character',
  does: 'Can do',
  stops: 'Can stop',
  nothing: 'Nothing',
};

export const ending = {
  title: (you: boolean, name: string) =>
    you ? 'The bridge is yours' : `${name} takes the bridge`,
  /** Whoever won has left the table since. */
  gone: 'The station has a new commander',
  text: (you: boolean) =>
    you
      ? 'Everyone else has left. The station listens to you now.'
      : 'Everyone else has left the station.',
};

export const scoreWords = {
  title: 'Score at this table',
  player: 'Player',
  games: 'Games',
  won: 'Won',
  you: 'You',
  left: 'left',
  wonOf: (won: number, played: number) => `won ${won} of ${played}`,
};

const CLAIMS: Readonly<Record<Act, string>> = {
  income: 'took income',
  supply: 'called a supply drop',
  airlock: 'opened the airlock for',
  tax: 'claimed the Quartermaster, to take 3 cells',
  sabotage: 'claimed the Saboteur, to sabotage',
  steal: 'claimed the Smuggler, to steal from',
  exchange: 'claimed the Envoy, to exchange crew',
};

const WHY: Readonly<Record<Loss, string>> = {
  bluff: 'for a bluff',
  challenge: 'for a wrong challenge',
  airlock: 'to the airlock',
  sabotage: 'to sabotage',
};

/** The log: each line stands after the name of who did it. */
export const history = {
  act: (act: Act, at: string | null) =>
    at === null ? CLAIMS[act] : `${CLAIMS[act]} ${at}`,
  challenge: (name: string) => `challenged ${name}`,
  proof: (who: Character, shown: boolean) =>
    `${shown ? 'showed' : 'did not show'} the ${crew[who].name}`,
  refund: (count: number) => `got ${cells(count)} back`,
  block: (who: Character) => `blocked as ${crew[who].name}`,
  gain: (count: number) => `got ${cells(count)}`,
  stolen: (count: number, from: string) => `took ${cells(count)} from ${from}`,
  exchanged: 'exchanged crew with the deck',
  lost: (who: Character, why: Loss) => `lost the ${crew[who].name} ${WHY[why]}`,
  out: 'is out of the game',
  won: 'took the bridge',
};
