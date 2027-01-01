/** Everything the table says. */
import type { PlayerId } from '@mh-tabletop/platform';

import { ALL_GOODS, gains, gives, total } from '../goods';
import type {
  Action,
  CardKind,
  Garden,
  Gift,
  Good,
  Goods,
  Happening,
  Landmark,
  Part,
  Piece,
  Source,
  Trade,
  Village,
  Wonder,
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
/** What a harbour trades. */
const rateText = (good: Good | null) =>
  `${good === null ? 'any 3 of a kind' : `2 ${GOODS[good]}`} for 1`;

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
    text: 'Move the storm, then take a good from someone there.',
  },
  builders: {
    name: 'Bridge builders',
    text: 'Build 2 bridges for free.',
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

/** The Stormcaller where raiders hold the homes: no storm is there to move. */
export const ARMS =
  'Turn an airship of your line into a stormship: the one nearest to where the line begins.';
const STEERS = 'Move the storm or the raider, then take a good from someone there.';
const LINKS = 'Build 2 bridges or airships for free, or one of each.';
/** What a card does on this map: airships fly there, and there may be a raider, or raiders. */
export interface Sky {
  flies: boolean;
  raider: boolean;
  raided: boolean;
}
export const cardText = (kind: CardKind, { flies, raider, raided }: Sky): string => {
  if (kind === 'builders' && flies) return LINKS;
  if (kind === 'stormcaller' && raided) return ARMS;
  return kind === 'stormcaller' && raider ? STEERS : CARDS[kind].text;
};

export const WONDER_WORDS: Record<Wonder, { name: string; needs: string }> = {
  theatre: { name: 'Sky Theatre', needs: '2 windmills' },
  wall: { name: 'Long Wall', needs: 'a home at a wall stone' },
  bridge: { name: 'Rainbow Bridge', needs: 'a home at a bridge stone' },
  owl: {
    name: 'Great Owl',
    needs: 'a windmill at a harbour, and a route of 5 or more',
  },
  palace: { name: 'Cloud Palace', needs: '1 windmill and 6 points' },
  lighthouse: { name: 'Star Lighthouse', needs: 'a home at a lighthouse stone' },
  library: { name: 'Whispering Library', needs: '2 windmills' },
};

const a = (piece: Piece) => `${piece === 'airship' ? 'an' : 'a'} ${piece}`;

const gardenText = ({ good, kind }: Garden): string => {
  if (kind === 'sky') return OPEN_SKY;
  if (kind === 'golden') return `a ${GOLDEN}`;
  return good === null ? HOLLOW : `${good === 1 ? 'an' : 'a'} ${GARDEN_NAMES[good]}`;
};

const giftText = (gift: Gift): string => {
  switch (gift.kind) {
    case 'lantern':
      return 'a lost lantern: 1 point';
    case 'card':
      return 'a card';
    case 'harbour':
      return `a harbour: ${rateText(gift.good)}`;
  }
};

type Of<T extends Happening['type']> = Extract<Happening, { type: T }>;

/** Everyone's kites of one roll, together. */
function kiteText({ from, short }: Of<'kites'>) {
  const got = new Map<PlayerId, number>();
  for (const { to } of from) for (const id of to) got.set(id, (got.get(id) ?? 0) + 1);
  const spare = from.reduce((sum, village) => sum + village.spare, 0);
  return [
    ...[...got].map(([by, count]) => ({
      by,
      text: `got ${count === 1 ? 'a kite' : `${count} kites`}.`,
    })),
    ...(spare > 0
      ? [{ by: null, text: `${several(spare, 'spare kite')} made up what was missing.` }]
      : []),
    ...(short.length > 0
      ? [
          {
            by: null,
            text:
              from.length > 0
                ? 'The other village had too few kites for everyone, so it gave none.'
                : 'There were too few kites for everyone, so nobody got one.',
          },
        ]
      : []),
  ];
}

/** What the raiders' fleet did where it stopped. */
function raidText({ strength, against, count, lost }: Of<'raided'>): string {
  const met = `raiders ${strength}, stormships ${against}`;
  if (strength < against) return `drove the raiders off (${met}).`;
  if (strength === against) return `held out against the raiders (${met}).`;
  const what = lost === null ? several(count, 'good') : goodsText(lost);
  return count === 0
    ? `had nothing for the raiders to take (${met}).`
    : `lost ${what} to the raiders (${met}).`;
}

function attackText({ strength, against, lairs, lost }: Of<'attacked'>): string {
  const met = `raiders ${strength}, stormships ${against}`;
  return lost.length === 0 && against > strength
    ? `won at the roost (${met}): ${lairs === 0 ? 'the last lair is gone' : `${several(lairs, 'lair')} left`}.`
    : `lost ${several(lost.length, 'airship')} at the roost (${met}).`;
}

/**
 * What happened, as who did it and what: in the past, so that it is right for
 * you as for anyone else. Nobody in front when it is a sentence by itself.
 */
export function told(
  what: Happening,
  nameOf: NameOf,
  /** Whether raiders hold the homes: then no storm is there. */
  raided = false,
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
        `${what.spoils ? 'took' : what.found ? 'found' : 'started with'} ${goodsText(what.goods)}${what.spoils ? ' from the raiders' : ''}.`,
      );
    case 'turn':
      return [];
    case 'rolled': {
      const number = what.dice[0] + what.dice[1];
      return line(
        what.by,
        `rolled ${number}.${number === 7 && !raided ? ' The storm wakes!' : ''}`,
      );
    }
    case 'harvest': {
      const got = Object.entries(what.got);
      const short = what.short.map((good) =>
        line(null, `The supply ran out of ${GOODS[good]}.`),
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
        `took ${what.kite ? 'a kite' : what.good === null ? 'a good' : `1 ${GOODS[what.good]}`} from ${nameOf(what.from)}.`,
      );
    case 'took':
      return line(what.by, `found ${giftText(what.gift)}.`);
    case 'village':
      return line(
        what.by,
        what.kite
          ? 'reached a village and got a kite.'
          : 'reached a village that has no kites left.',
      );
    case 'kites':
      return kiteText(what);
    case 'prowled':
      return line(
        null,
        what.way === null
          ? 'Every home is free: the raiders are gone.'
          : `The raiders flew on ${several(what.way.length, 'place')}.`,
      );
    case 'raided':
      return line(what.who, raidText(what));
    case 'armed':
      return line(what.by, 'turned an airship into a stormship.');
    case 'attacked':
      return line(what.by, attackText(what));
    case 'freed':
      return line(what.by, 'won back a lost home!');
    case 'claimed':
      return line(what.by, `chose a wonder: the ${WONDER_WORDS[what.wonder].name}.`);
    case 'raised':
      return line(
        what.by,
        `built step ${what.level} of the ${WONDER_WORDS[what.wonder].name}.`,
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
      return [
        ...(what.last ? line(null, 'Only 3 villages have kites left.') : []),
        ...(what.winners ?? [what.by]).map((by) => ({ by, text: 'won the game!' })),
      ];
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
  striking: 'The die for the raiders rolls…',
  throws: (names: string) => `Waiting for ${names} to roll.`,
  first: 'Place your first cottage.',
  second: 'Place your second cottage.',
  /** The last one before the game begins. */
  last: (which: 'second' | 'third') =>
    `Place your ${which} cottage. It brings your first goods.`,
  bridge: 'Now a bridge beside it.',
  link: 'Now a bridge or an airship beside it.',
  harbour: (good: Good | null) => `Place a harbour: ${rateText(good)}.`,
  moor: (good: Good | null) =>
    `Place your harbour beside a home of yours: ${rateText(good)}.`,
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
  /** For driving off the raiders. */
  spoils: (owed: number, left: number) =>
    left === 0
      ? `Take ${owed === 1 ? 'this' : 'these'}?`
      : 'You drove the raiders off! Choose any good.',
  chooseSpoils: (names: string) =>
    `Waiting for ${names} to choose a good for driving the raiders off.`,
  mayAttack: 'You can attack the raiders now.',
  attack: (count: number) =>
    `Attack with ${several(count, 'stormship')}? You win a lair if one die shows less. It ends your turn.`,
  whichAirship: 'Which airship should fly on? One can move each turn.',
  sail: 'Where should it fly?',
  steal: 'Who do you take a good from?',
  /** The raider can also take a kite. */
  rob: 'Who do you take something from?',
  what: (name: string) => `What do you take from ${name}?`,
  steals: (name: string, kites: boolean) =>
    `${name} is taking ${kites ? 'a good or a kite' : 'a good'}.`,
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
  noPlace: (what: Piece, flies: boolean) =>
    what === 'cottage'
      ? `No place for a cottage yet: extend your ${flies ? 'bridges or airships' : 'bridges'} first.`
      : what === 'windmill'
        ? 'A windmill takes the place of a cottage, and you have none.'
        : what === 'airship'
          ? 'No place for an airship: it goes on from another of yours, or from a home on the coast.'
          : 'No place for another bridge.',
  noPieces: (what: Piece) => `You have no ${what}s left.`,
  noCards: (count: number) => `All ${count} cards are gone.`,
  asked: 'Waiting for the others’ answers.',
  refused: 'Nobody wants this trade.',
  offered: (name: string) => `${name} has an idea for a trade.`,
  yes: (name: string) => `You said yes. Now ${name} chooses.`,
  proposed: (name: string) => `${name} sees your idea for a trade.`,
  lastKites: 'The game ends when one more village has no kites left.',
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
  /** Before the game, over another 12. */
  start: 'Move the storm',
  good: 'A good',
  kite: 'A kite',
  take: 'Take',
  fly: 'Fly there',
  pick: 'Move it',
  move: 'Move one',
  attack: 'Attack',
  wonders: 'Wonders',
  other: { bridge: 'A bridge instead', airship: 'An airship instead' },
  harbour: (good: Good | null) =>
    `Or ${good === null ? '3 for 1' : `2 ${GOODS[good]} for 1`}`,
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
  harbour: (good: Good | null) => `Harbour: ${rateText(good)}`,
  finds: (gift: Gift) => `Finds ${giftText(gift)}`,
  /** A line that gets to a village. */
  reaches: ({ number }: Village) => `Reaches the village of ${number}`,
  brings: ({ number, left }: Village) =>
    left === 0
      ? 'It has no kites left'
      : `You get a kite now, and one when a ${number} is rolled`,
  /** On the line to a lost home. */
  west: 'Goes on towards your lost home',
  left: (count: number) => `${several(count, 'more airship')} to get there`,
  there: 'Reaches your lost home',
  attack: 'Then you can attack the raiders',
  stone: (wonder: Wonder) => `Lets you choose the ${WONDER_WORDS[wonder].name}`,
  opens: 'Opens a place for a cottage',
  flies: 'Flies further out',
  move: 'Move this airship',
  moves: 'Then choose where it flies',
  clouds: 'Opens the clouds there',
  shore: 'Reaches a new shore',
  prize: (points: number) => `A new shore: ${several(points, 'point')} more`,
  raider: 'Send the raider here',
  robs: (who: string, kites: boolean) =>
    `Takes ${kites ? 'a good or a kite' : 'a good'} from ${who}`,
  noFleet: 'No airship to rob is here',
  beside: (what: string) => (what === '' ? 'On an empty shore' : `Beside ${what}`),
  extends: 'Extends your bridges',
  leads: (to: string) => `Leads to ${to || 'an empty shore'}`,
  noEnd: 'No free place at the end',
  route: (before: number, after: number) =>
    before === after
      ? `Your longest route stays ${after}`
      : `Your longest route: ${before} → ${after}`,
  noRoute: 'The longest route brings no points here',
};

/** About what lies at the small islands and who lives there, for whoever taps it. */
export const looks = {
  gift: (gift: Gift): { title: string; text: string } => {
    const text = 'It goes to the first airship that gets here';
    switch (gift.kind) {
      case 'lantern':
        return { title: 'A lost lantern', text: `${text}: 1 point.` };
      case 'card':
        return { title: 'A card', text: `${text}. Nobody knows which one it is.` };
      case 'harbour':
        return {
          title: `A harbour: ${rateText(gift.good)}`,
          text: `${text}, to be placed beside a home.`,
        };
    }
  },
  village: (
    { number, left }: Village,
    /** Whether a line of yours leads there. */
    yours: boolean,
  ): { title: string; text: string } => ({
    title: left === 0 ? 'No kites left' : `${several(left, 'kite')} left`,
    text:
      left === 0
        ? 'This village gives nothing more.'
        : yours
          ? `You get one when a ${number} is rolled.`
          : `Fly a line of airships here: you get one at once, and one when a ${number} is rolled.`,
  }),
  /** `name` is null for yourself. */
  roost: (name: string | null, lairs: number): { title: string; text: string } => ({
    title: name === null ? 'Your lost home' : `The lost home of ${name}`,
    text: `Raiders hold it, with ${lairs} of 3 lairs left.${name === null ? ' Get your line of airships here, then attack.' : ''}`,
  }),
  fleet: {
    title: 'The raiders’ fleet',
    text: 'After every roll it flies on by the lower of the dice, and attacks whoever has a home around it.',
  },
  stone: (wonder: Wonder): { title: string; text: string } => ({
    title: `A stone of the ${WONDER_WORDS[wonder].name}`,
    text: 'Whoever has a home here can choose that wonder. Nobody can begin here.',
  }),
  wonder: (
    wonder: Wonder,
    name: string | null,
    level: number,
  ): { title: string; text: string } => ({
    title: WONDER_WORDS[wonder].name,
    text:
      name === null
        ? `Nobody builds it yet. It needs ${WONDER_WORDS[wonder].needs}.`
        : `${capital(name)}: step ${level} of 4.`,
  }),
  /** For whoever can't see them. */
  label: {
    village: 'Villages',
    gift: 'What lies around the islands',
    roost: 'Homes that raiders hold',
    fleet: 'The raiders',
    stone: 'Stones for wonders',
    wonder: 'Wonders',
  },
  name: (number: number) => `The village of ${number}`,
  spare: (count: number) => several(count, 'spare kite'),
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
    /** What else is on their flag, in words. */
    more: string | null,
    route: boolean,
    circle: boolean,
    next: boolean,
  ) =>
    [
      `${name}: ${several(points, 'point')}`,
      several(goods, 'good'),
      several(cards, 'hidden card'),
      ...(more === null ? [] : [more]),
      ...(route ? ['longest route'] : []),
      ...(circle ? ['storm circle'] : []),
      ...(next ? ['builds after this turn'] : []),
    ].join(', '),
  kites: (count: number) => several(count, 'kite'),
  stormships: (count: number) => several(count, 'stormship'),
  wonder: (level: number) => `wonder at step ${level} of 4`,
  next: 'next',
  takeFrom: (name: string, goods: number, kites = 0) =>
    [name, several(goods, 'good'), ...(kites > 0 ? [several(kites, 'kite')] : [])].join(
      ', ',
    ),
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
  /** There is nothing it could do. */
  idle: {
    place: 'No place for one now',
    goods: 'The supply is empty',
    airship: 'No airship for it now',
  },
  callers: (count: number) =>
    `Stormcallers you played: ${count}. The first with 3 gets the storm circle, 2 points.`,
  choose: (count: number) =>
    count === 1
      ? 'Choose 1 good from the supply.'
      : 'Choose 2 goods from the supply. The same twice is fine.',
  name: 'Which good must everyone give you?',
  clear: 'Clear',
  drew: 'You drew a card',
  found: 'You found a card',
  drawn: (kind: CardKind, landmark: boolean, sky: Sky) =>
    landmark
      ? 'Worth 1 point. Hidden until it wins you the game.'
      : `${cardText(kind, sky)} From your next turn.`,
  plays: (name: string, card: Action) => `${name} played ${CARDS[card].name}`,
};

export const wonderWords = {
  title: 'Wonders of the Sky',
  text: 'You can only have one, and you keep it. Each of its 4 steps costs the same.',
  steps: (level: number) => `Step ${level} of 4`,
  needs: (wonder: Wonder) => `Needs ${WONDER_WORDS[wonder].needs}`,
  yours: 'You build this one',
  by: (name: string) => `${name} builds this one`,
  cost: (goods: Goods) => `Each step costs ${goodsText(goods)}`,
  choose: 'Choose it',
  chooses: (wonder: Wonder) => `Choose the ${WONDER_WORDS[wonder].name}`,
  build: (level: number) => `Build step ${level}`,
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
  kept: 'Harbours to place',
  lanterns: 'Lost lanterns',
  kites: 'Kites',
  stormships: 'Stormships',
  home: 'Their lost home',
  yourHome: 'Your lost home',
  lairs: (count: number) =>
    count === 0 ? 'won back' : `${several(count, 'lair')} of raiders`,
  wonder: 'Wonder',
  built: (wonder: Wonder, level: number) =>
    `${WONDER_WORDS[wonder].name}, step ${level} of 4`,
  worth: (count: number, points: number) =>
    points === 0 ? `${count}` : `${count}, ${several(points, 'point')}`,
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
  lantern: many('lost lantern'),
  kite: many('kite'),
  route: () => 'Longest route',
  circle: () => 'Storm circle',
  landmark: many('landmark'),
};

export const ending = {
  you: 'You win!',
  wins: (name: string) => `${name} wins!`,
  /** Several with as many points and as many kites. */
  win: (all: string) => `${all} win!`,
  last: (kites: boolean) =>
    `Only 3 villages have kites left, so the most points win${kites ? ', and of those the most kites' : ''}.`,
  /** A wonder that is finished wins, whatever the points are. */
  finished: (wonder: Wonder) => `The ${WONDER_WORDS[wonder].name} is finished!`,
  highest: (wonder: Wonder, level: number) =>
    `The ${WONDER_WORDS[wonder].name} is the highest wonder, with ${several(level, 'step')}.`,
  home: (yours: boolean) => `And ${yours ? 'your' : 'their'} lost home is free again.`,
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
    lantern: 'Lost lanterns',
    kite: 'Kites',
    route: 'Longest route',
    circle: 'Storm circle',
    landmark: 'Landmarks',
  } satisfies Record<Source, string>,
} as const;
