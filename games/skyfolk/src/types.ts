import type { PlayerId } from '@mh-tabletop/platform';

/** The goods in the order every list of them has. */
export const GOODS = ['bloomwood', 'amber', 'silk', 'sunseed', 'skyglass'] as const;
/** A good, as its place in `GOODS`. */
export type Good = 0 | 1 | 2 | 3 | 4;
/** How many of each good. */
export type Goods = [number, number, number, number, number];
/**
 * What a trade does for whoever's turn it is: more of one good, less of
 * another. One number for each good, so nobody can swap a good for itself.
 */
export type Trade = Goods;

export const LANDMARKS = [
  'moon-gate',
  'star-dome',
  'bell-tower',
  'cloud-fountain',
  'wind-harp',
] as const;
export type Landmark = (typeof LANDMARKS)[number];
/** The cards that are played, one a turn. */
export const ACTIONS = ['stormcaller', 'builders', 'windfall', 'gathering'] as const;
export type Action = (typeof ACTIONS)[number];
export type CardKind = Action | Landmark;

export type Piece = 'bridge' | 'airship' | 'cottage' | 'windmill';

/** A map with open sky between its islands, and for how many. */
export type MapId =
  | `${'shores' | 'islands' | 'fog' | 'desert'}-${3 | 4 | 6}`
  | `${'world' | 'lanterns' | 'kites' | 'roost' | 'wonders'}-${4 | 6}`;

export interface Garden {
  /** What grows here; nothing on the Hollow Isle. */
  good: Good | null;
  /** The roll that brings it. */
  number: number | null;
  /** Open sky, clouds that nobody has looked behind yet, or a golden garden, which gives any good. */
  kind?: 'sky' | 'clouds' | 'golden' | 'edge';
}

export interface Harbour {
  edge: number;
  /** The good it trades two for one; `null` trades three of anything. */
  good: Good | null;
}

/** An island as it was laid, by the places of its `Land`. */
export interface Board {
  gardens: Garden[];
  harbours: Harbour[];
  /** None on the island alone. */
  map?: MapId;
}

/** What lies at a small island for the first airship that gets there. */
export type Gift =
  { kind: 'lantern' } | { kind: 'card' } | { kind: 'harbour'; good: Good | null };

/** Where kites are made. */
export interface Village {
  number: number;
  /** The kites it still has. */
  left: number;
  /** Who has a line from a home to it. */
  with: PlayerId[];
}

/** A home that raiders took from someone. */
export interface Roost {
  /** The corner where it stands. */
  at: number;
  /** The corner their line of airships has to pass first. */
  landing: number;
  /** How many lairs the raiders still have there; without any it is free. */
  lairs: number;
}

export const WONDERS = [
  'theatre',
  'wall',
  'bridge',
  'owl',
  'palace',
  'lighthouse',
  'library',
] as const;
export type Wonder = (typeof WONDERS)[number];
/** A wonder of the sky: who builds it, and how many of its steps are done. */
export interface Rising {
  by: PlayerId | null;
  level: number;
}

export interface Home {
  by: PlayerId;
  windmill: boolean;
}

export interface Held {
  kind: CardKind;
  /** The turn it was bought in, which is too early to play it. */
  turn: number;
}

/** The dice everyone threw. */
export type Throws = Record<PlayerId, [number, number]>;

/** What is asked now, and of whom. */
export type Step =
  /** The host may have the island laid again, unless it is always the same. */
  | {
      kind: 'board';
      fixed?: true;
      /** The gardens where the host may have the storm begin. */
      storms?: number[];
    }
  /**
   * Dice for the first turn. Whoever is `among` them throws once a round, in
   * any order; those who tie for the highest go on to the next.
   */
  | { kind: 'first'; round: number; among: PlayerId[]; thrown: Throws }
  /** Everyone in turn places the harbour drawn for them, before the first cottage. */
  | { kind: 'harbour'; good: Good | null; left: number; first: PlayerId }
  /** The first cottages, once round and once back; where three are placed, round again. */
  | { kind: 'cottage'; placed: number }
  | { kind: 'bridge'; placed: number; from: number }
  | { kind: 'roll' }
  /** Everyone with too much gives back this many. */
  | { kind: 'discard'; owes: Record<PlayerId, number> }
  | { kind: 'storm' }
  /** From the ones with `kites`, it can be one of those instead of a good. */
  | { kind: 'steal'; from: PlayerId[]; kites?: PlayerId[] }
  /** They place a harbour they found beside a home of theirs, and then `next` goes on. */
  | { kind: 'moor'; next: Exclude<AfterGolden, null> }
  /** Bridges to build for free, or airships. */
  | { kind: 'bridges'; left: number }
  /**
   * Everyone at a golden garden takes this many goods of their choice; what each
   * chose stays secret until all have. It follows a roll of `number`, or whoever
   * found the garden behind the clouds takes theirs, and then `next` goes on.
   */
  | {
      kind: 'golden';
      owes: Record<PlayerId, number>;
      number: number | null;
      next: AfterGolden;
      /** They drove the raiders off: each takes theirs at once, and then this roll goes on. */
      dice?: [number, number];
    }
  | { kind: 'act' }
  | {
      kind: 'over';
      winner: PlayerId;
      /** Everyone who won, when it is not one alone. */
      winners?: PlayerId[];
      /** The villages ran out of kites, so whoever had the most points won. */
      last?: true;
    };

/** What goes on once everyone has chosen their goods. */
export type AfterGolden = Extract<
  Step,
  { kind: 'act' | 'bridge' | 'bridges' | 'cottage' | 'roll' }
> | null;

/** What someone says to the player whose turn it is. */
export type Answer = { kind: 'yes' } | { kind: 'no' } | { kind: 'trade'; trade: Trade };

/** The trades on the table, all as whoever's turn it is would make them. */
export interface Talk {
  offer: { id: number; trade: Trade } | null;
  answers: Record<PlayerId, Answer>;
}

/** Everything that happened, in order. What only some may know is `null` for the rest. */
export type Happening =
  | { type: 'laid' }
  /** Dice for the first turn. */
  | { type: 'threw'; by: PlayerId; dice: [number, number] }
  | { type: 'tied'; who: PlayerId[] }
  | { type: 'first'; by: PlayerId; sum: number }
  | { type: 'harbour'; by: PlayerId; at: number; good: Good | null }
  | { type: 'placed'; by: PlayerId; what: 'bridge' | 'airship' | 'cottage'; at: number }
  /** With the second cottage, or `found` behind the clouds. */
  | { type: 'goods'; to: PlayerId; goods: Goods; found?: true; spoils?: true }
  | { type: 'turn'; by: PlayerId; second?: boolean }
  | { type: 'rolled'; by: PlayerId; dice: [number, number] }
  /** `short` are the goods there were too few of, so not everything came. */
  | { type: 'harvest'; got: Record<PlayerId, Goods>; short: Good[] }
  /** An airship moved on. */
  | { type: 'sailed'; by: PlayerId; from: number; to: number }
  /** The clouds opened. */
  | { type: 'found'; by: PlayerId; at: number; garden: Garden }
  /** Someone's first home on another island. */
  | { type: 'shore'; by: PlayerId; at: number; points: number }
  /** The raider flew on; `null` is away from everything. */
  | { type: 'raider'; by: PlayerId; to: number | null }
  | { type: 'returned'; by: PlayerId; goods: Goods }
  | { type: 'storm'; by: PlayerId; to: number }
  | { type: 'stolen'; by: PlayerId; from: PlayerId; good: Good | null; kite?: true }
  /** An airship got to what lay there. */
  | { type: 'took'; by: PlayerId; at: number; gift: Gift }
  /** Someone's line reached a village, which gave a `kite` if it had any. */
  | { type: 'village'; by: PlayerId; at: number; kite: boolean }
  /**
   * A roll brought kites, some of them from the `spare` ones; the villages in `short`
   * would have needed more than there are, and gave none.
   */
  | {
      type: 'kites';
      from: { at: number; to: PlayerId[]; spare: number }[];
      short: number[];
    }
  /** The raiders' fleet flew on along its way; `null` once every home is free. */
  | { type: 'prowled'; way: number[] | null }
  /**
   * The fleet attacked someone with so much strength, `against` so many stormships.
   * Only they know what they `lost`.
   */
  | {
      type: 'raided';
      who: PlayerId;
      strength: number;
      against: number;
      count: number;
      lost: Goods | null;
    }
  /** An airship became a stormship. */
  | { type: 'armed'; by: PlayerId; at: number }
  /** Someone attacked their roost: the raiders threw `strength`. */
  | {
      type: 'attacked';
      by: PlayerId;
      at: number;
      strength: number;
      against: number;
      /** How many lairs are left. */
      lairs: number;
      /** The airships it cost. */
      lost: number[];
    }
  | { type: 'freed'; by: PlayerId; at: number }
  | { type: 'claimed'; by: PlayerId; wonder: Wonder }
  | { type: 'raised'; by: PlayerId; wonder: Wonder; level: number }
  | { type: 'built'; by: PlayerId; what: Piece; at: number; free: boolean }
  | { type: 'bought'; by: PlayerId }
  | { type: 'played'; by: PlayerId; card: Action }
  | { type: 'windfall'; by: PlayerId; goods: Goods }
  | { type: 'gathered'; by: PlayerId; good: Good; from: Record<PlayerId, number> }
  /** With another player, or with the supply. */
  | { type: 'traded'; by: PlayerId; with: PlayerId | null; trade: Trade }
  | { type: 'route'; to: PlayerId | null }
  | { type: 'circle'; to: PlayerId }
  | { type: 'won'; by: PlayerId; winners?: PlayerId[]; last?: true };

/** What lies on the island for all to see. */
export interface Island {
  board: Board;
  bridges: Record<number, PlayerId>;
  homes: Record<number, Home>;
  /** The garden the storm is over; -1 where there is none. */
  storm: number;
  /** Airships by their edges. Tables without open sky have none, nor what follows. */
  airships?: Record<number, PlayerId>;
  /** The open sky where the raider is; `null` when it is away. */
  raider?: number | null;
  /** The points that came with a home on another island, by its corner. */
  prizes?: Record<number, number>;
  /** What still lies at the small islands, by its edge. */
  gifts?: Record<number, Gift>;
  /** How many lanterns each has found. */
  lanterns?: Record<PlayerId, number>;
  /** The harbours each found that have no place yet. */
  kept?: Record<PlayerId, (Good | null)[]>;
  /** By their corners. */
  villages?: Record<number, Village>;
  /** How many kites each has, and how many there are for villages with too few. */
  kites?: Record<PlayerId, number>;
  spare?: number;
  /** Everyone's home that the raiders hold, or held. */
  roosts?: Record<PlayerId, Roost>;
  /** The open sky where the raiders' fleet is; `null` once it is gone. */
  prowler?: number | null;
  /** The airships that are stormships, by their edges. */
  stormships?: number[];
  wonders?: Partial<Record<Wonder, Rising>>;
}

/** What is still to come, the next at the end each time. */
export interface Hidden {
  /** Behind the clouds, and the numbers for it. */
  places: Garden[];
  numbers: number[];
  /** What the harbours trade that are still to be placed. */
  harbours?: (Good | null)[];
  /** The cards that lie at the small islands. */
  cards?: CardKind[];
}

export interface SkyfolkState extends Island {
  seed: string;
  /** In turn order. */
  players: PlayerId[];
  host: PlayerId;
  /** The host chose a balanced island. */
  balanced: boolean;
  /** Nobody may know. */
  hidden?: Hidden;
  /** The host wants the map as it is drawn. */
  drawn?: true;
  /** The islands each has been on, or began on. */
  known?: Record<PlayerId, string[]>;
  /** This turn's airships, which stay where they are, and whether another moved. */
  fleet?: { built: number[]; moved: boolean };
  /** What everyone chose at the golden gardens so far. Only they know. */
  picks?: Record<PlayerId, Goods>;
  /** How often the island was laid. */
  laid: number;
  hands: Record<PlayerId, Goods>;
  cards: Record<PlayerId, Held[]>;
  /** The top is the end. */
  deck: CardKind[];
  /** How many Stormcallers each has played. */
  callers: Record<PlayerId, number>;
  route: PlayerId | null;
  circle: PlayerId | null;
  turn: PlayerId;
  /** Counts the turns from 1; 0 while the first cottages are placed. */
  turns: number;
  /**
   * In a game of five or six, whether this turn is the second of a pair: no
   * dice, and trades only with the supply. Tables from before have none.
   */
  second?: boolean;
  rolled: boolean;
  /** A card was played this turn. */
  carded: boolean;
  step: Step;
  talk: Talk;
  /** Counts the offers, so an answer says which one it is for. */
  offers: number;
  /** The latest of them; `total` is how many there were. */
  happened: Happening[];
  total: number;
  /** How many there were before the latest move. */
  before: number;
  /** How long this step has shown what happens, in ms: that is not time to think. */
  shows: number;
  moves: number;
}

export type SkyfolkIntent =
  | { type: 'begin' }
  | { type: 'again' }
  /** With `good`, which of several harbours they found. */
  | {
      type: 'place';
      at: number;
      airship?: boolean | undefined;
      good?: Good | null | undefined;
    }
  | { type: 'roll' }
  | { type: 'return'; goods: Goods }
  | { type: 'storm'; to: number }
  | { type: 'raid'; to: number | null }
  | { type: 'steal'; from: PlayerId; kite?: boolean | undefined }
  | { type: 'pick'; goods: Goods }
  | { type: 'sail'; from: number; to: number }
  | { type: 'build'; what: Piece; at: number }
  | { type: 'buy' }
  /** Against the roost at the end of their line; it ends the turn. */
  | { type: 'attack' }
  | { type: 'claim'; wonder: Wonder }
  /** The next step of their own wonder. */
  | { type: 'raise' }
  | { type: 'play'; card: 'stormcaller' | 'builders' }
  | { type: 'play'; card: 'windfall'; goods: Goods }
  | { type: 'play'; card: 'gathering'; good: Good }
  /** A trade with the supply, at the best rate of each good. */
  | { type: 'supply'; trade: Trade }
  | { type: 'offer'; trade: Trade }
  | { type: 'withdraw' }
  | { type: 'answer'; offer: number; yes: boolean }
  /** Someone else's own idea, an answer to an offer or out of nowhere. */
  | { type: 'propose'; trade: Trade }
  | { type: 'retract' }
  | { type: 'decline'; with: PlayerId }
  /** The trade is named, so nobody agrees to one that has just changed. */
  | { type: 'deal'; with: PlayerId; trade: Trade }
  | { type: 'end' };

export interface SkyfolkView extends Island {
  you: PlayerId | null;
  host: PlayerId;
  players: PlayerId[];
  /** Your own goods and cards; `null` for someone who watches. */
  hand: Goods | null;
  cards: { kind: CardKind; fresh: boolean }[] | null;
  /** How many goods and cards everyone holds. */
  holds: Record<PlayerId, { goods: number; cards: number }>;
  callers: Record<PlayerId, number>;
  route: PlayerId | null;
  circle: PlayerId | null;
  /** What all can see; everything, once the game is over. */
  points: Record<PlayerId, number>;
  /** Everyone's landmarks, once the game is over. */
  landmarks: Record<PlayerId, Landmark[]> | null;
  turn: PlayerId;
  turns: number;
  /** The second turn of a pair: no dice, and trades only with the supply. */
  second: boolean;
  rolled: boolean;
  carded: boolean;
  /** At golden gardens, only whoever has yet to choose owes something. */
  step: Step;
  /** What you chose at the golden gardens, while others still think. */
  pick: Goods | null;
  fleet: { built: number[]; moved: boolean };
  /** The points it takes to win. */
  goal: number;
  talk: Talk;
  /** How many of each good the supply has, where 2 means two or more. */
  stock: Goods;
  deck: number;
  happened: Happening[];
  total: number;
}

/** What brings points. */
export type Source =
  'cottage' | 'windmill' | 'shore' | 'lantern' | 'kite' | 'route' | 'circle' | 'landmark';
/** One part of someone's points. */
export interface Part {
  source: Source;
  /** How many of them there are. */
  count: number;
  points: number;
  landmark: Landmark | null;
}
