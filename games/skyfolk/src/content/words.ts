/** Everything the table says. */
import type { PlayerId } from '@mh-tabletop/platform';

import { ALL_GOODS, gains, gives, total } from '../goods';
import type {
  Action,
  CardKind,
  Garden,
  Good,
  Goods,
  Happening,
  Landmark,
  Part,
  Piece,
  Source,
  Trade,
} from '../types';
import { GOODS } from '../types';

/** What to call someone in the middle of a sentence. */
export type NameOf = (id: PlayerId) => string;

export const goodName = (good: Good): string => GOODS[good];
/** "2 amber and 1 silk". */
export function goodsText(goods: Goods): string {
  const all = ALL_GOODS.filter((good) => goods[good] > 0).map(
    (good) => `${goods[good]} ${GOODS[good]}`,
  );
  const last = all.pop() ?? 'nothing';
  return all.length === 0 ? last : `${all.join(', ')} and ${last}`;
}
const tradeText = (trade: Trade) =>
  `${goodsText(gives(trade))} for ${goodsText(gains(trade))}`;
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const several = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** What grows in a garden. */
export const GARDEN_NAMES: Record<Good, string> = {
  0: 'blossom orchard',
  1: 'amber cliff',
  2: 'moth meadow',
  3: 'sun terrace',
  4: 'crystal peak',
};
export const HOLLOW = 'the Hollow Isle';
export const GOLDEN = 'golden garden';
export const OPEN_SKY = 'open sky';
export const CLOUDS = 'the clouds';

export const PIECE_NAMES: Record<Piece | 'card', string> = {
  bridge: 'Bridge',
  airship: 'Airship',
  cottage: 'Cottage',
  windmill: 'Windmill',
  card: 'Card',
};

export const CARDS: Record<CardKind, { name: string; text: string }> = {
  stormcaller: {
    name: 'Stormcaller',
    text: 'Move the storm, or the raider on the open sky, then take a good from someone there.',
  },
  builders: {
    name: 'Bridge builders',
    text: 'Build 2 bridges for free, or airships on the open sky.',
  },
  windfall: { name: 'Windfall', text: 'Take any 2 goods from the supply.' },
  gathering: {
    name: 'Gathering',
    text: 'Name one good. Everyone gives you all they have of it.',
  },
  'moon-gate': { name: 'Moon gate', text: 'Worth 1 point.' },
  'star-dome': { name: 'Star dome', text: 'Worth 1 point.' },
  'bell-tower': { name: 'Bell tower', text: 'Worth 1 point.' },
  'cloud-fountain': { name: 'Cloud fountain', text: 'Worth 1 point.' },
  'wind-harp': { name: 'Wind harp', text: 'Worth 1 point.' },
};

const a = (piece: Piece) => `${piece === 'airship' ? 'an' : 'a'} ${piece}`;

const gardenText = ({ good, kind }: Garden): string => {
  if (kind === 'sky') return OPEN_SKY;
  if (kind === 'golden') return `a ${GOLDEN}`;
  return good === null ? HOLLOW : `${good === 1 ? 'an' : 'a'} ${GARDEN_NAMES[good]}`;
};

/**
 * What happened, as who did it and what: in the past, so that it is right for
 * you as for anyone else. Nobody in front when it is a sentence by itself.
 */
export function told(
  what: Happening,
  nameOf: NameOf,
): { by: PlayerId | null; text: string }[] {
  const line = (by: PlayerId | null, text: string) => [{ by, text }];
  switch (what.type) {
    case 'laid':
      return line(null, 'A new island rose from the clouds.');
    case 'threw':
      return line(what.by, `rolled ${what.dice[0] + what.dice[1]} for the first turn.`);
    case 'tied':
      return line(null, `${capital(names(what.who.map(nameOf)))} tied and roll again.`);
    case 'first':
      return line(what.by, `got the first turn with ${what.sum}.`);
    case 'placed':
      return line(what.by, `placed ${a(what.what)}.`);
    case 'goods':
      return line(
        what.to,
        `${what.found ? 'found' : 'started with'} ${goodsText(what.goods)}.`,
      );
    case 'turn':
      return [];
    case 'rolled': {
      const number = what.dice[0] + what.dice[1];
      return line(what.by, `rolled ${number}.${number === 7 ? ' The storm wakes!' : ''}`);
    }
    case 'harvest': {
      const got = Object.entries(what.got);
      const short = what.short.map((good) =>
        line(null, `The supply had too little ${GOODS[good]} for everyone.`),
      );
      return [
        ...(got.length === 0 && short.length === 0
          ? line(null, 'The gardens gave nothing.')
          : got.map(([by, goods]) => ({ by, text: `got ${goodsText(goods)}.` }))),
        ...short.flat(),
      ];
    }
    case 'harbour':
      return line(what.by, 'placed a harbour.');
    case 'sailed':
      return line(what.by, 'moved an airship.');
    case 'found':
      return line(what.by, `opened the clouds: ${gardenText(what.garden)}.`);
    case 'shore':
      return line(what.by, `reached a new shore: ${several(what.points, 'point')}.`);
    case 'raider':
      return line(what.by, `sent the raider ${what.to === null ? 'away' : 'on'}.`);
    case 'returned':
      return line(what.by, `gave back ${goodsText(what.goods)}.`);
    case 'storm':
      return line(what.by, 'moved the storm.');
    case 'stolen':
      return line(
        what.by,
        `took ${what.good === null ? 'a good' : `1 ${GOODS[what.good]}`} from ${nameOf(what.from)}.`,
      );
    case 'built':
      return line(what.by, `built ${a(what.what)}${what.free ? ' for free' : ''}.`);
    case 'bought':
      return line(what.by, 'drew a card.');
    case 'played':
      return line(what.by, `played ${CARDS[what.card].name}.`);
    case 'windfall':
      return line(what.by, `took ${goodsText(what.goods)} from the supply.`);
    case 'gathered': {
      const from = Object.entries(what.from).map(([id, n]) => `${n} from ${nameOf(id)}`);
      return line(
        what.by,
        `called for all ${GOODS[what.good]}: ${from.length === 0 ? 'nobody had any' : from.join(', ')}.`,
      );
    }
    case 'traded':
      return line(
        what.by,
        `traded ${tradeText(what.trade)} with ${what.with === null ? 'the supply' : nameOf(what.with)}.`,
      );
    case 'route':
      return what.to === null
        ? line(null, 'Nobody holds the longest route now.')
        : line(what.to, 'took the longest route: 2 points.');
    case 'circle':
      return line(what.to, 'took the storm circle: 2 points.');
    case 'won':
      return line(what.by, 'won the game!');
  }
}

/** What is asked of you, and what you wait for. */
export const says = {
  island: 'Everyone sees the island. Do you like it?',
  map: 'Everyone sees the islands. Ready?',
  waitIsland: (name: string) => `${name} is looking for a good island.`,
  throw: 'Roll the dice: the highest goes first.',
  throwAgain: 'You tied for the highest. Roll again!',
  rolling: 'The dice are rolling…',
  throws: (names: string) => `Waiting for ${names} to roll.`,
  first: 'Place your first cottage.',
  second: 'Place your second cottage. It brings your first goods.',
  bridge: 'Now a bridge beside it.',
  link: 'Now a bridge or an airship beside it.',
  harbour: (good: Good | null) =>
    `Place a harbour: ${good === null ? 'any 3 of a kind' : `2 ${GOODS[good]}`} for 1.`,
  places: (name: string, what: string) => `${name} is placing a ${what}.`,
  roll: 'Your turn. What will the gardens give?',
  act: 'Build, trade or end your turn.',
  turn: (name: string) => `It’s ${name}’s turn.`,
  /** The second of a pair of turns, in a game of five or six. */
  build: 'Your turn to build.',
  builds: (name: string) => `${name} builds.`,
  rollNow: 'Your turn: roll the dice.',
  onlySupply: 'No dice, and only the supply trades.',
  afterYou: (name: string) => `${name} builds after you.`,
  youAfter: 'You build right after.',
  after: (name: string) => `${name} builds right after.`,
  give: (owed: number, left: number) =>
    left === 0
      ? `Give these ${owed} back?`
      : `More than 7 goods: give back ${left} more.`,
  gives: (names: string) => `Waiting for ${names} to give goods back.`,
  storm: 'Where should the storm go?',
  storms: (name: string) => `${name} is sending the storm.`,
  raider: 'Where should the raider go?',
  either: 'Send the storm or the raider?',
  sends: (name: string) => `${name} is sending the storm or the raider.`,
  /** From the golden gardens. */
  take: (owed: number, left: number) =>
    left === 0
      ? `Take ${owed === 1 ? 'this' : 'these'}?`
      : `The golden garden gives any good: choose ${left}.`,
  choose: (names: string) => `Waiting for ${names} to choose from the golden gardens.`,
  whichAirship: 'Which airship should fly on? One can move each turn.',
  sail: 'Where should it fly?',
  steal: 'Who do you take a good from?',
  steals: (name: string) => `${name} is taking a good.`,
  free: (left: number) =>
    left === 2 ? 'Place your first free bridge.' : 'Place your free bridge.',
  freeLink: (left: number) =>
    `Place your ${left === 2 ? 'first ' : ''}free bridge or airship.`,
  frees: (name: string) => `${name} is building for free.`,
  where: (what: Piece) => `Where should your ${what} go?`,
  again: (what: Piece | 'harbour' | 'storm' | 'raider') =>
    what === 'storm' || what === 'raider'
      ? `Tap it again to send the ${what}.`
      : 'Tap it again to build here.',
  againFly: 'Tap it again to fly there.',
  againMove: 'Tap it again to move it.',
  rollFirst: 'Roll the dice first, then build.',
  needs: (what: Piece | 'card', goods: Goods) =>
    `${capital(what === 'card' ? 'a card' : a(what))} still needs ${goodsText(goods)}.`,
  noPlace: (what: Piece) =>
    what === 'cottage'
      ? 'No place for a cottage yet: extend your bridges first.'
      : what === 'windmill'
        ? 'A windmill takes the place of a cottage, and you have none.'
        : what === 'airship'
          ? 'No place for an airship: it starts from a home of yours on the coast.'
          : 'No place for another bridge.',
  noPieces: (what: Piece) => `You have no ${what}s left.`,
  noCards: (count: number) => `All ${count} cards are gone.`,
  asked: 'Waiting for the others’ answers.',
  refused: 'Nobody wants this trade.',
  offered: (name: string) => `${name} has an idea for a trade.`,
  yes: (name: string) => `You said yes. Now ${name} chooses.`,
  proposed: (name: string) => `${name} sees your idea for a trade.`,
  over: '',
};

export const buttons = {
  again: 'Another island',
  begin: 'Begin here',
  roll: 'Roll',
  end: 'End turn',
  trade: 'Trade',
  propose: 'Offer a trade',
  cards: 'Cards',
  back: 'Back',
  build: 'Build',
  place: 'Place',
  send: 'Send',
  storm: 'The storm',
  raider: 'The raider',
  away: 'Send it away',
  take: 'Take',
  fly: 'Fly there',
  pick: 'Move it',
  move: 'Move one',
  other: { bridge: 'A bridge instead', airship: 'An airship instead' },
  give: 'Give back',
  retract: 'Take it back',
  above: 'Look from above',
  route: 'Show the route',
  close: 'Close',
};

export const names = (list: readonly string[]) => {
  const last = list.at(-1) ?? '';
  return list.length < 2 ? last : `${list.slice(0, -1).join(', ')} and ${last}`;
};

/** About a place that was chosen, before anything is done there. */
export const tips = {
  storm: (garden: string) => `Send the storm to ${garden}`,
  stops: (who: string) => `Stops goods for ${who}`,
  nobody: 'Nobody lives here',
  double: 'Doubles what this place gives',
  pays: (rolls: number) => `Pays on ${rolls} of 36 rolls`,
  gives: (goods: string) => goods || 'Gives nothing',
  on: (good: Good | 'golden', number: number, storm: boolean) =>
    `${good === 'golden' ? 'any good' : GOODS[good]} on ${number}${storm ? ' (storm)' : ''}`,
  start: (goods: Goods) => `You start with ${goodsText(goods)}`,
  harbour: (good: Good | null) =>
    good === null ? 'Harbour: any 3 of a kind for 1' : `Harbour: 2 ${GOODS[good]} for 1`,
  opens: 'Opens a place for a cottage',
  flies: 'Flies further out',
  move: 'Move this airship',
  moves: 'Then choose where it flies',
  clouds: 'Opens the clouds there',
  shore: 'Reaches a new shore',
  prize: (points: number) => `A new shore: ${several(points, 'point')} more`,
  raider: 'Send the raider here',
  robs: (who: string) => `Takes a good from ${who}`,
  noFleet: 'No airship to rob is here',
  beside: (what: string) => (what === '' ? 'On an empty shore' : `Beside ${what}`),
  extends: 'Extends your bridges',
  leads: (to: string) => `Leads to ${to || 'an empty shore'}`,
  noEnd: 'No free place at the end',
  route: (before: number, after: number) =>
    before === after
      ? `Your longest route stays ${after}`
      : `Your longest route: ${before} → ${after}`,
};

export const things = {
  /** `name` is null for yourself. */
  near: (name: string | null, points: number, goal: number) =>
    `${name === null ? 'You have' : `${name} has`} ${points} of ${goal} points`,
  island: 'The island',
  places: 'Places to choose from',
  gardens: 'Send a flare',
  flare: (garden: string) => `Send a flare over ${garden}`,
  /** `name` is null for yourself. */
  flared: (name: string | null, garden: string) =>
    `${name === null ? 'You send' : `${name} sends`} a flare over ${garden}`,
  hand: 'Your goods',
  held: (count: number, good: Good) => `${count} ${GOODS[good]}`,
  takeOne: (good: Good, taken: number) => `Take 1 ${GOODS[good]}, ${taken} chosen`,
  giveOne: (good: Good, left: number) => `Give back 1 ${GOODS[good]}, ${left} left`,
  build: 'What you can build',
  make: (what: Piece | 'card', missing: Goods) =>
    total(missing) === 0
      ? PIECE_NAMES[what]
      : `${PIECE_NAMES[what]}, needs ${goodsText(missing)}`,
  player: (
    name: string,
    points: number,
    goods: number,
    cards: number,
    route: boolean,
    circle: boolean,
    next: boolean,
  ) =>
    [
      `${name}: ${several(points, 'point')}`,
      several(goods, 'good'),
      several(cards, 'hidden card'),
      ...(route ? ['longest route'] : []),
      ...(circle ? ['storm circle'] : []),
      ...(next ? ['builds after this turn'] : []),
    ].join(', '),
  next: 'next',
  takeFrom: (name: string, goods: number) => `${name}, ${several(goods, 'good')}`,
  threw: (name: string, a: number, b: number) => `${name}: rolled ${a + b}`,
  dice: (a: number, b: number) => `The dice show ${a} and ${b}`,
  loading: 'Raising the island…',
  missing:
    'This browser can’t draw the island: it needs WebGL 2. Try a newer browser, or turn on hardware acceleration.',
  lost: 'The picture of the island was lost.',
  retry: 'Draw it again',
};

export const trading = {
  title: 'Trade',
  you: 'You',
  get: '+ you get',
  give: '− you give',
  more: (good: Good) => `Get one more ${GOODS[good]}`,
  less: (good: Good) => `Give one more ${GOODS[good]}`,
  /** For whoever can't see the pictures. */
  so: (trade: Trade) =>
    `You give ${goodsText(gives(trade))} and get ${goodsText(gains(trade))}`,
  have: (count: number) => `have ${count}`,
  rate: (rate: number) => `${rate} for 1`,
  quick: 'From the supply:',
  quickly: (rate: number, good: Good) => `Give the supply ${rate} ${GOODS[good]}`,
  ask: 'Ask everyone',
  supply: 'Trade with the supply',
  change: 'Change it',
  back: 'Back',
  thinking: 'thinking…',
  no: 'No, thanks',
  yes: 'Yes',
  only: 'Would trade',
  agree: 'Trade',
  tradeWith: (name: string) => `Trade with ${name}`,
  offers: (name: string) => `${name} offers a trade`,
  propose: (name: string) => `Offer ${name} a trade`,
  youGet: 'You get',
  youGive: 'You give',
  instead: 'Offer this instead',
  send: 'Offer it',
  cannot: 'You don’t have what they ask for.',
};

export const cardWords = {
  title: 'Your cards',
  none: 'You have none yet. A card costs 1 silk, 1 sunseed and 1 skyglass.',
  play: 'Play',
  hidden: 'Hidden until you win',
  notYet: 'From your next turn',
  once: 'One card a turn',
  onTurn: 'On your turn',
  notNow: 'Not right now',
  callers: (count: number) =>
    `Stormcallers you played: ${count}. The first with 3 gets the storm circle, 2 points.`,
  choose: (count: number) =>
    count === 1
      ? 'Choose 1 good from the supply.'
      : 'Choose 2 goods from the supply. The same twice is fine.',
  name: 'Which good must everyone give you?',
  clear: 'Clear',
  drew: 'You drew a card',
  drawn: (kind: CardKind, landmark: boolean) =>
    landmark
      ? 'Worth 1 point. Hidden until it wins you the game.'
      : `${CARDS[kind].text} From your next turn.`,
  plays: (name: string, card: Action) => `${name} played ${CARDS[card].name}`,
};

export const person = {
  title: (name: string, points: number) => `${name}, ${several(points, 'point')}`,
  goods: 'Goods in hand',
  cards: 'Hidden cards',
  callers: 'Stormcallers played',
  circle: (count: number, holds: boolean) => `${count}${holds ? ', storm circle' : ''}`,
  route: 'Longest route',
  longest: (count: number, holds: boolean) => `${count}${holds ? ', the longest' : ''}`,
  harbours: 'Harbours',
  harbour: (good: Good | null) => (good === null ? '3 for 1' : `2 ${GOODS[good]} for 1`),
  none: 'none',
  left: 'Pieces left',
  pieces: (
    bridges: number,
    airships: number | null,
    cottages: number,
    windmills: number,
  ) =>
    [
      several(bridges, 'bridge'),
      ...(airships === null ? [] : [several(airships, 'airship')]),
      several(cottages, 'cottage'),
      several(windmills, 'windmill'),
    ].join(', '),
};

const many = (what: string) => (count: number) =>
  `${count} ${what}${count === 1 ? '' : 's'}`;
const counted: Record<Source, (count: number) => string> = {
  cottage: many('cottage'),
  windmill: many('windmill'),
  shore: () => 'New shores',
  route: () => 'Longest route',
  circle: () => 'Storm circle',
  landmark: many('landmark'),
};

export const ending = {
  you: 'You win!',
  wins: (name: string) => `${name} wins!`,
  gone: 'The game is over.',
  revealed: (landmarks: readonly Landmark[]) =>
    `Hidden landmarks revealed: ${names(landmarks.map((kind) => CARDS[kind].name))}.`,
  player: 'Player',
  all: 'All points',
  skip: 'Show the result',
  part: ({ source, count, landmark }: Part) =>
    landmark !== null ? CARDS[landmark].name : counted[source](count),
  columns: {
    cottage: 'Cottages',
    windmill: 'Windmills',
    shore: 'New shores',
    route: 'Longest route',
    circle: 'Storm circle',
    landmark: 'Landmarks',
  } satisfies Record<Source, string>,
} as const;
