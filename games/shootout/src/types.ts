import type { PlayerId } from '@mh-tabletop/platform';

export type Suit = '♠' | '♥' | '♦' | '♣';
export type Value =
  '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
/** A value and a suit, as printed in a card's corner: `10♣`. */
export type Face = `${Value}${Suit}`;

/** The base game, or an expansion the host can add to it. */
export type SetId = 'base' | 'cowtown';

export type CardKind =
  | 'shot'
  | 'dodge'
  | 'beer'
  | 'saloon'
  | 'stagecoach'
  | 'payday'
  | 'store'
  | 'steal'
  | 'drop'
  | 'gatling'
  | 'ambush'
  | 'duel'
  | 'barrel'
  | 'mustang'
  | 'scope'
  | 'jail'
  | 'dynamite'
  | 'repeater'
  | 'range2'
  | 'range3'
  | 'range4'
  | 'range5'
  // Cowtown
  | 'binoculars'
  | 'hideout'
  | 'sidestep'
  | 'punch'
  | 'long-shot'
  | 'honky-tonk'
  | 'tequila'
  | 'whisky'
  | 'brawl'
  | 'bible'
  | 'iron-plate'
  | 'sombrero'
  | 'ten-gallon-hat'
  | 'buffalo-rifle'
  | 'can-can'
  | 'canteen'
  | 'covered-wagon'
  | 'derringer'
  | 'howitzer'
  | 'knife'
  | 'pepperbox'
  | 'mail-rider';

/** One card of the deck: its kind and which copy it is, such as `dodge-7`. */
export type CardId = string;

export type CharacterId =
  | 'draw-when-hit'
  | 'red-second'
  | 'swap'
  | 'take-from-attacker'
  | 'first-from-hand'
  | 'own-barrel'
  | 'best-of-three'
  | 'two-flips'
  | 'own-mustang'
  | 'first-from-discard'
  | 'own-scope'
  | 'heal'
  | 'two-dodges'
  | 'last-card'
  | 'take-the-fallen'
  | 'many-shots'
  // Cowtown
  | 'diamond-proof'
  | 'still-tables'
  | 'draw-per-wound'
  | 'any-dodge'
  | 'heal-on-death'
  | 'draw-on-death'
  | 'draw-three'
  | 'keep-ten'
  | 'double-beer'
  | 'one-only'
  | 'life-for-cards'
  | 'two-for-shot'
  | 'green-for-cards'
  | 'any-store'
  | 'draw-from-table'
  | 'borrow'
  | 'share-draw'
  | 'draw-off-turn';

/** An event that changes the rules for a round. */
export type EventId =
  | 'blessing'
  | 'curse'
  | 'ghost-town'
  | 'gold-fever'
  | 'hangover'
  | 'trigger-happy'
  | 'gang'
  | 'doctor'
  | 'preacher'
  | 'sermon'
  | 'thirst'
  | 'train'
  | 'handcuffs'
  | 'fresh-start'
  | 'twelve'
  | 'old-mine'
  | 'close-quarters'
  | 'blood-brothers'
  | 'back-from-grave'
  | 'strong-drink'
  | 'lasso'
  | 'frontier-law'
  | 'red-or-black'
  | 'fresh-horses'
  | 'ricochet'
  | 'who-flinches'
  | 'steady-aim'
  | 'judge'
  | 'unfinished'
  | 'full-hand';

export type Colour = 'red' | 'black';

export type Role = 'sheriff' | 'deputy' | 'outlaw' | 'renegade';

export interface Person {
  role: Role;
  character: CharacterId;
  lives: number;
  maxLives: number;
  hand: CardId[];
  /** What lies in front of them, oldest first. */
  table: CardId[];
  out: boolean;
  /** Whose ability they have until their next turn, for those who borrow one. */
  borrowed?: CharacterId;
  /** Who they could become with a fresh start; everyone knows. */
  spare?: CharacterId;
  /** Out, but playing one more turn as a ghost. */
  ghost?: true;
  /** Cards they have still to draw once the duel they are in is over. */
  owed?: number;
}

/** Why a card is flipped from the deck. */
export type Flip = 'dynamite' | 'jail' | 'barrel' | 'again';

/**
 * Something that has to happen. Some steps happen by themselves, others wait
 * for their player; `n` numbers those, from the moment they first wait.
 */
export type Step = {
  player: PlayerId;
  n?: number;
} /** Start a turn; `extra` if it is one more for the same player. */ & (
  | { t: 'begin'; extra?: true }
  /** What comes before the turn's cards: an ability to borrow, a dynamite, a jail. */
  | { t: 'prepare' }
  /** Flip a card and see what it brings. */
  | { t: 'flip'; why: Flip }
  /** Choose which of the flipped cards counts. */
  | { t: 'choose'; why: Flip; cards: CardId[] }
  /** Draw the turn's cards. */
  | { t: 'draw' }
  /** Keep `keep` of these and put the others back: they name the odd one out. */
  | { t: 'put-back'; cards: CardId[]; keep: number }
  | { t: 'play' }
  /** Discard down to one card per life; `begun` once a card has gone, and there is no going back to play. */
  | { t: 'discard'; begun?: true }
  /**
   * They are shot at, by nobody if an event does it: `needs` more dodges, with
   * `barrels` left to try. It costs them a life, or the card the shot is `at`,
   * or in a test of nerves (`flinch`) two lives, and it goes round until then.
   */
  | {
      t: 'dodge';
      by: PlayerId | null;
      needs: number;
      barrels: number;
      at?: CardId;
      flinch?: true;
    }
  /** Play a shot or lose a life to `by`, who played the ambush. */
  | { t: 'ambush'; by: PlayerId }
  /** Their move in a duel with `against`, which `starter` began. */
  | { t: 'duel'; against: PlayerId; starter: PlayerId }
  /** Take one of the cards turned up; then everyone in `next` does. */
  | { t: 'pick'; cards: CardId[]; next: PlayerId[] }
  /** Choose whose ability to have until the next turn. */
  | { t: 'borrow' }
  /** Give one of `cards` to the first of `to`; whatever is left when nobody is, they keep. */
  | { t: 'give'; cards: CardId[]; to: PlayerId[] }
  /**
   * Take one of the cards `from` left behind; then `next` does. `forfeits`: a
   * sheriff who put out his own deputy, whose share goes to the discards.
   */
  | { t: 'inherit'; from: PlayerId; next: PlayerId; forfeits?: PlayerId }
  /** Discard one of the green cards in front of them. */
  | { t: 'shed' }
  /** Give one of their lives to someone who misses one, or not. */
  | { t: 'give-life' }
  /** Become their second character, or not. */
  | { t: 'become' }
  /** Guess the colour of the top card instead of drawing; `right` were so far. */
  | { t: 'guess'; right: number }
  /** Swap any of their cards for new ones, or none. */
  | { t: 'swap' }
  /** Name the only suit they play this turn. */
  | { t: 'suit' }
  /** A ghost's turn is over, and so are they. */
  | { t: 'fade' }
  /** Choose which card `target` loses to a brawl. */
  | { t: 'brawl'; target: PlayerId }
  /** Lose lives, through `by` unless it was nobody's doing. */
  | { t: 'hurt'; lives: number; by: PlayerId | null }
  /** Out of lives: the last chance to gain some. `lost` is what the hit took. */
  | { t: 'last-chance'; lost: number; by: PlayerId | null }
  | { t: 'out'; by: PlayerId | null }
);

export type Intent =
  /**
   * Play a card, on `target` if it needs one; `take` says which of their cards,
   * and `pay` is the other card discarded with it, for those that need one, or
   * the second of two shots fired together.
   */
  | {
      type: 'play';
      card: CardId;
      target?: PlayerId;
      take?: CardId | 'hand';
      pay?: CardId;
    }
  /** Answer with a card: a dodge, a shot, or a beer on a last chance. */
  | { type: 'answer'; card: CardId }
  | { type: 'barrel' }
  | { type: 'give-in' }
  /** Where the first card of the turn comes from. */
  | { type: 'draw'; from: 'deck' | 'discard' | PlayerId }
  /** Choose one of the cards on offer. */
  | { type: 'pick'; card: CardId }
  /** Use a character's ability: `cards` it costs, at `target` if it needs one. */
  | { type: 'ability'; cards?: CardId[]; target?: PlayerId }
  /** Have this character's ability until the next turn. */
  | { type: 'borrow'; character: CharacterId }
  /** Use a card that lies in front of you, on `target` if it needs one. */
  | { type: 'use'; card: CardId; target?: PlayerId; take?: CardId | 'hand' }
  /** Choose a card of `from`'s: one on their table, or one from their hand unseen. */
  | { type: 'take'; from: PlayerId; card: CardId | 'hand' }
  | { type: 'heal'; cards: [CardId, CardId] }
  /** Some of the cards that are too many, or all of them at once. */
  | { type: 'discard'; cards: CardId[] }
  | { type: 'end' }
  /** Says no to what is offered, or stops guessing. */
  | { type: 'pass' }
  /** Gain a life instead of drawing. */
  | { type: 'drink' }
  | { type: 'give-life'; target: PlayerId }
  | { type: 'become' }
  | { type: 'guess'; colour: Colour }
  | { type: 'swap'; cards: CardId[] }
  | { type: 'name'; suit: Suit }
  /** Takes back ending the turn, before anything is discarded. */
  | { type: 'keep-playing' };

export type Refusal =
  | 'over'
  | 'not_now'
  | 'not_in_hand'
  | 'no_target'
  | 'needless_target'
  | 'out_of_reach'
  | 'shot_already'
  | 'nothing_to_take'
  | 'have_one'
  | 'jailed_already'
  | 'not_the_sheriff'
  | 'wrong_card'
  | 'healthy'
  | 'too_many'
  | 'no_pay'
  | 'needless_pay'
  | 'not_on_table'
  | 'settling'
  | 'unaffected'
  | 'quiet'
  | 'last_life'
  | 'used_up'
  | 'no_beer'
  | 'no_shots'
  | 'no_laying'
  | 'other_suit'
  | 'must_first';

export type LogWhat =
  | 'turn'
  | 'plays'
  | 'uses'
  | 'answers'
  | 'dodges'
  | 'draws'
  | 'shows'
  | 'flips'
  | 'takes'
  | 'drops'
  | 'picks'
  | 'discards'
  | 'loses'
  | 'gains'
  | 'explodes'
  | 'passes'
  | 'free'
  | 'locked'
  | 'heals'
  | 'out'
  | 'punished'
  | 'borrows'
  | 'gives'
  | 'trades'
  | 'shoots'
  | 'stores'
  | 'arrives'
  | 'shares'
  | 'becomes'
  | 'stows'
  | 'guesses'
  | 'names'
  | 'again'
  | 'haunts'
  | 'fades'
  | 'returns';

/** Something everyone saw. A card that moved unseen is only counted. */
export interface LogEntry {
  id: number;
  what: LogWhat;
  player: PlayerId;
  target?: PlayerId;
  card?: CardId;
  /** The card that saved them lay in front of them, rather than in their hand. */
  laid?: true;
  count?: number;
  /** Where they drew from, if not off the deck. */
  from?: 'discard';
  event?: EventId;
  /** The suit they named, or the character they became. */
  suit?: Suit;
  character?: CharacterId;
}

export type Side = 'law' | 'outlaws' | 'renegade';

/** The events of a game. One is in force at a time, from the second round on. */
export interface Events {
  now: EventId | null;
  /** The next one first. Everyone sees that one, and nobody any other. */
  coming: EventId[];
  /** The seats whose turn is still to come this round, also of those who are out. */
  left: PlayerId[];
}

export interface Turn {
  /** Whose it is, or was, once it is `over` and an event arrives before the next. */
  player: PlayerId;
  over?: true;
  number: number;
  /** How many shots they fired. */
  shots: number;
  /** The cards they laid that can't be used yet. */
  laid: CardId[];
  /** How often they used their ability. */
  used: number;
  /** One more turn for the same player. */
  extra?: true;
  /** The only suit they can play from their hand. */
  suit?: Suit;
  /** The card they have to play if they can. */
  must?: CardId;
}

/** Plain data, so a room can store it and replay it. */
export interface ShootoutState {
  /** Everyone in seating order, also those who are out. */
  players: PlayerId[];
  people: Record<PlayerId, Person>;
  /** Top first. */
  deck: CardId[];
  /** Top last. */
  discard: CardId[];
  /** Everyone who has ever been out, in that order. */
  fell: PlayerId[];
  /** `null` in a game without events. */
  events: Events | null;
  turn: Turn;
  /** What is still to happen; the last one is next. */
  steps: Step[];
  /** How many steps have waited for someone so far. */
  waits: number;
  /** How long cards and events were held up since the step began that waits now, in ms. */
  held?: number;
  seed: string;
  /** How often chance has decided something, so it never decides the same way twice. */
  chances: number;
  log: LogEntry[];
  /** How many things were logged so far, also those dropped from `log`. */
  logged: number;
  won: { side: Side; players: PlayerId[] } | null;
}

/** What everyone can see of a player, and what the viewer alone knows about them. */
export interface PersonView {
  character: CharacterId;
  lives: number;
  maxLives: number;
  /** How many cards they hold. */
  cards: number;
  table: CardId[];
  /** `null` while it is a secret. */
  role: Role | null;
  out: boolean;
  /** Whose ability they have until their next turn, if they borrowed one. */
  borrowed: CharacterId | null;
  /** Who they could become with a fresh start. */
  spare: CharacterId | null;
  /** Playing one more turn though they are out. */
  ghost: boolean;
  /** How far they are for the viewer, while both are in the game. */
  distance: number | null;
}

export interface ShootoutView {
  /** `null` for someone who only watches. */
  you: PlayerId | null;
  hand: CardId[];
  role: Role | null;
  /** How far their weapon reaches, while they are in the game. */
  reach: number | null;
  people: Record<PlayerId, PersonView>;
  turn: { player: PlayerId; number: number };
  /** `null` in a game without events. */
  events: {
    now: EventId | null;
    /** The one that comes next, and how many there are with it. */
    next: EventId | null;
    left: number;
    /** Whose turn comes after this one. */
    after: PlayerId | null;
    /** The only suit played from the hand this turn. */
    suit: Suit | null;
    /** The card that has to be played this turn, if it can. */
    must: CardId | null;
  } | null;
  deckCount: number;
  /** The top of the discard pile. */
  discard: CardId | null;
  /** Cards on the table that were laid this turn and can't be used yet. */
  settling: CardId[];
  /** Who the table waits for and why: `needs` more cards, because of `by`, or about them. */
  asking: {
    t: Step['t'];
    player: PlayerId;
    by: PlayerId | null;
    needs: number;
    /** Cards that lie face up to choose from. */
    open: CardId[];
    /** What those were flipped for, if they were. */
    why: Flip | null;
    /** The card a shot is aimed at, rather than its player. */
    at: CardId | null;
    /** Whether it is a test of nerves, which costs two lives. */
    flinch: boolean;
  } | null;
  /** Cards only the viewer is looking at. */
  private: CardId[];
  /** Every move the viewer can make. */
  moves: Intent[];
  /** On the viewer's turn: why a card of theirs can't be played. */
  stuck: Partial<Record<CardId, Refusal>>;
  log: LogEntry[];
  won: ShootoutState['won'];
}
