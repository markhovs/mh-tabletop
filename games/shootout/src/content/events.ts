import type { EventId } from '../types';

export type EventDeck = 'town' | 'wild';

export interface EventText {
  name: string;
  deck: EventDeck;
  /** What it does, in the few words that fit under its name on the table. */
  line: string;
  /** All of what it does. */
  text: string;
  /** Always the last of its deck, and in force until the game is over. */
  last?: true;
}

/** The decks the events come in. */
export const eventDecks: Record<EventDeck, string> = {
  town: 'Town Talk',
  wild: 'Wild Country',
};

/** Every event: its name and what players read. What each does is in the rules. */
export const events: Record<EventId, EventText> = {
  blessing: {
    name: 'Blessing',
    deck: 'town',
    line: 'Every card is a heart',
    text: 'Every card counts as a heart, whatever is printed on it.',
  },
  curse: {
    name: 'Curse',
    deck: 'town',
    line: 'Every card is a spade',
    text: 'Every card counts as a spade, whatever is printed on it.',
  },
  'ghost-town': {
    name: 'Ghost Town',
    deck: 'town',
    line: 'Whoever is out plays as a ghost',
    text: 'Whoever is out still gets a turn, as a ghost. A ghost draws 3 cards and can’t be hurt. When the turn ends, the ghost is gone again.',
  },
  'gold-fever': {
    name: 'Gold Fever',
    deck: 'town',
    line: 'Turns go the other way',
    text: 'This round, turns go the other way, starting with the sheriff. Cards still work clockwise.',
  },
  hangover: {
    name: 'Hangover',
    deck: 'town',
    line: 'Nobody has an ability',
    text: 'Nobody can use their character’s ability.',
  },
  'trigger-happy': {
    name: 'Trigger-Happy',
    deck: 'town',
    line: 'You may play a second Shot',
    text: 'On your turn you may play one Shot more than usual.',
  },
  gang: {
    name: 'Gang in Town',
    deck: 'town',
    line: 'Everyone discards a green card',
    text: 'The gang arrives: everyone with green cards in front of them discards one of their choice.',
  },
  doctor: {
    name: 'The Doctor',
    deck: 'town',
    line: 'The weakest gain a life',
    text: 'The doctor arrives: whoever has the fewest lives gains one. If several do, each of them gains one.',
  },
  preacher: {
    name: 'The Preacher',
    deck: 'town',
    line: 'No Beer',
    text: 'Nobody can play a Beer.',
  },
  sermon: {
    name: 'Sunday Sermon',
    deck: 'town',
    line: 'No Shots on your own turn',
    text: 'Nobody can play a Shot during their own turn.',
  },
  thirst: {
    name: 'Thirst',
    deck: 'town',
    line: 'Draw one card less',
    text: 'At the start of your turn, draw one card less.',
  },
  train: {
    name: 'The Train’s In',
    deck: 'town',
    line: 'Draw one card more',
    text: 'At the start of your turn, draw one card more.',
  },
  handcuffs: {
    name: 'Handcuffs',
    deck: 'town',
    line: 'Play only one suit',
    text: 'After drawing, name a suit. This turn you can play only cards of that suit from your hand.',
  },
  'fresh-start': {
    name: 'Fresh Start',
    deck: 'town',
    line: 'You may become someone else',
    text: 'At the start of your turn you may become your second character for good, with 2 lives.',
  },
  twelve: {
    name: 'Twelve O’Clock',
    deck: 'town',
    line: 'Lose a life when your turn starts',
    text: 'Everyone loses a life at the start of their turn. This stays until the game is over.',
    last: true,
  },
  'old-mine': {
    name: 'Old Mine',
    deck: 'wild',
    line: 'Draw from the discards',
    text: 'At the start of your turn, draw from the discards. At the end of it, cards over your limit go face down on the deck.',
  },
  'close-quarters': {
    name: 'Close Quarters',
    deck: 'wild',
    line: 'Everyone is 1 away',
    text: 'Everyone is 1 away from everyone else. Only cards and abilities change that.',
  },
  'blood-brothers': {
    name: 'Blood Brothers',
    deck: 'wild',
    line: 'You may give a life away',
    text: 'At the start of your turn you may give one of your lives to someone who is missing one, but never your last.',
  },
  'back-from-grave': {
    name: 'Back from the Grave',
    deck: 'wild',
    line: 'The first one out returns',
    text: 'Whoever went out first comes back when it is their turn, with 2 lives and 2 cards.',
  },
  'strong-drink': {
    name: 'Strong Drink',
    deck: 'wild',
    line: 'Gain a life instead of drawing',
    text: 'At the start of your turn you may gain a life instead of drawing cards.',
  },
  lasso: {
    name: 'Lasso',
    deck: 'wild',
    line: 'Cards on the table do nothing',
    text: 'Cards that lie in front of anyone do nothing.',
  },
  'frontier-law': {
    name: 'Frontier Law',
    deck: 'wild',
    line: 'Show your second card and play it',
    text: 'Show everyone the second card you draw. If you can play it this turn, you have to.',
  },
  'red-or-black': {
    name: 'Red or Black',
    deck: 'wild',
    line: 'Guess your cards',
    text: 'Instead of drawing, guess the colour of the top card. If you are right, keep it, and you may guess again.',
  },
  'fresh-horses': {
    name: 'Fresh Horses',
    deck: 'wild',
    line: 'Swap cards once',
    text: 'After drawing you may swap any number of your cards for new ones, once.',
  },
  ricochet: {
    name: 'Ricochet',
    deck: 'wild',
    line: 'Shoot at cards on the table',
    text: 'On your turn you may discard a Shot to shoot at a card in front of someone else. A Dodge saves the card.',
  },
  'who-flinches': {
    name: 'Who Flinches',
    deck: 'wild',
    line: 'Dodge, or lose 2 lives',
    text: 'From the sheriff on, everyone plays a Dodge in turn, round and round. The first who doesn’t loses 2 lives, and it is over.',
  },
  'steady-aim': {
    name: 'Steady Aim',
    deck: 'wild',
    line: 'Two Shots at once take two Dodges',
    text: 'On your turn you may play two Shots together at someone in reach. It takes two Dodges to get out of the way. It isn’t your Shot of the turn.',
  },
  judge: {
    name: 'The Judge',
    deck: 'wild',
    line: 'Nothing may be laid down',
    text: 'Nobody can put cards in front of themselves or anyone else.',
  },
  unfinished: {
    name: 'Unfinished Business',
    deck: 'wild',
    line: 'A heart gives you another turn',
    text: 'At the end of your turn, flip a card. If it is a heart you play another turn, but only one.',
  },
  'full-hand': {
    name: 'A Shot per Card',
    deck: 'wild',
    line: 'One Shot at you per card you hold',
    text: 'At the start of your turn you are shot at once for every card in your hand. This stays until the game is over.',
    last: true,
  },
};
