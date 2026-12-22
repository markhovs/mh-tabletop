import type { CharacterId, SetId } from '../types';

export interface Character {
  name: string;
  /** The ability, as it stands on the character's card. */
  text: string;
  lives: number;
  /** The set they come with. */
  set: SetId;
}

/** The people at the table, by what they can do. */
export const characters: Record<CharacterId, Character> = {
  'draw-when-hit': {
    name: 'Stubborn Hank',
    text: 'Draws a card for every life lost.',
    lives: 4,
    set: 'base',
  },
  'red-second': {
    name: 'Ruby Vance',
    text: 'Shows the second card drawn each turn. If it is red, draws one more.',
    lives: 4,
    set: 'base',
  },
  swap: {
    name: 'Switch Kate',
    text: 'Plays shots as dodges, and dodges as shots.',
    lives: 4,
    set: 'base',
  },
  'take-from-attacker': {
    name: 'Grudge Mateo',
    text: 'For every life another player’s card costs him, takes a random card from their hand.',
    lives: 3,
    set: 'base',
  },
  'first-from-hand': {
    name: 'Dapper Finch',
    text: 'May take the first card of a turn from another player’s hand.',
    lives: 4,
    set: 'base',
  },
  'own-barrel': {
    name: 'Barrel Boone',
    text: 'Always has a barrel to hide behind.',
    lives: 4,
    set: 'base',
  },
  'best-of-three': {
    name: 'Far-Eye Nell',
    text: 'Looks at the top three cards each turn, and keeps two.',
    lives: 4,
    set: 'base',
  },
  'two-flips': {
    name: 'Two-Card Tess',
    text: 'Whenever she has to flip a card, she flips two and chooses which one counts.',
    lives: 4,
    set: 'base',
  },
  'own-mustang': {
    name: 'Ghost Wheeler',
    text: 'Everyone sees him one place further away.',
    lives: 3,
    set: 'base',
  },
  'first-from-discard': {
    name: 'Old Digger',
    text: 'May take the first card of a turn from the discard pile.',
    lives: 4,
    set: 'base',
  },
  'own-scope': {
    name: 'Eagle June',
    text: 'Sees everyone one place closer.',
    lives: 4,
    set: 'base',
  },
  heal: {
    name: 'Doc Tully',
    text: 'At any time, discards two cards to gain a life.',
    lives: 4,
    set: 'base',
  },
  'two-dodges': {
    name: 'Iron Whiskers',
    text: 'It takes two dodges to escape his shots.',
    lives: 4,
    set: 'base',
  },
  'last-card': {
    name: 'Last-Card Lil',
    text: 'Draws a card whenever her hand is empty.',
    lives: 4,
    set: 'base',
  },
  'take-the-fallen': {
    name: 'Undertaker Crane',
    text: 'Takes all the cards of anyone who goes out.',
    lives: 4,
    set: 'base',
  },
  'many-shots': {
    name: 'Red Kerchief',
    text: 'Plays as many shots a turn as she likes.',
    lives: 4,
    set: 'base',
  },
  'diamond-proof': {
    name: 'Diamondback Dale',
    text: 'Diamond cards other players play don’t touch him, except in a duel.',
    lives: 3,
    set: 'cowtown',
  },
  'still-tables': {
    name: 'Fair-Fight Fay',
    text: 'On her turn, what lies in front of other players does nothing.',
    lives: 4,
    set: 'cowtown',
  },
  'draw-per-wound': {
    name: 'Stitches McCoy',
    text: 'Draws one card, plus one for every life he is missing.',
    lives: 4,
    set: 'cowtown',
  },
  'any-dodge': {
    name: 'Quicksilver Ines',
    text: 'Any card in her hand can cancel a shot.',
    lives: 3,
    set: 'cowtown',
  },
  'heal-on-death': {
    name: 'Wake-Drinker Walt',
    text: 'Gains two lives whenever another player goes out.',
    lives: 4,
    set: 'cowtown',
  },
  'draw-on-death': {
    name: 'Coffin-Counter Cole',
    text: 'Draws two cards whenever another player goes out.',
    lives: 4,
    set: 'cowtown',
  },
  'draw-three': {
    name: 'Greedy Gil',
    text: 'Draws three cards instead of two.',
    lives: 3,
    set: 'cowtown',
  },
  'keep-ten': {
    name: 'Packrat Paddy',
    text: 'May keep up to ten cards at the end of his turn.',
    lives: 3,
    set: 'cowtown',
  },
  'double-beer': {
    name: 'Thirsty Theo',
    text: 'A beer gives him two lives.',
    lives: 4,
    set: 'cowtown',
  },
  'one-only': {
    name: 'One-Only Kip',
    text: 'Whatever he puts into play, every other card of that name in play is discarded.',
    lives: 4,
    set: 'cowtown',
  },
  'life-for-cards': {
    name: 'Blood-Price Bo',
    text: 'On his turn, may give up a life for two cards, as often as he likes, but never his last.',
    lives: 4,
    set: 'cowtown',
  },
  'two-for-shot': {
    name: 'Trade-Shot Tucker',
    text: 'Once a turn, may discard two cards to shoot someone within reach. It isn’t his shot of the turn.',
    lives: 4,
    set: 'cowtown',
  },
  'green-for-cards': {
    name: 'Pawnbroker Pike',
    text: 'Twice a turn, may discard a green card from his hand to draw two cards.',
    lives: 4,
    set: 'cowtown',
  },
  'any-store': {
    name: 'Shopkeeper Silas',
    text: 'Once a turn, may play any card from his hand as a General Store.',
    lives: 4,
    set: 'cowtown',
  },
  'draw-from-table': {
    name: 'Lasso Lena',
    text: 'Instead of drawing, may take one card that lies in front of any player, herself too.',
    lives: 4,
    set: 'cowtown',
  },
  borrow: {
    name: 'Mimic Mae',
    text: 'When her turn starts, picks another player in the game and has their ability until her next turn.',
    lives: 3,
    set: 'cowtown',
  },
  'share-draw': {
    name: 'Generous Gideon',
    text: 'Draws a card for every player and one more, keeps two, and gives one to each other player.',
    lives: 3,
    set: 'cowtown',
  },
  'draw-off-turn': {
    name: 'Busy Bess',
    text: 'Draws a card for every card she plays or uses when it isn’t her turn.',
    lives: 4,
    set: 'cowtown',
  },
};
