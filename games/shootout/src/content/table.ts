/** The words on the table itself. */
export const words = {
  you: 'You',
  deck: 'Deck',
  discardPile: 'Discard pile',
  nothingDiscarded: 'Nothing discarded yet',
  hand: 'Your hand',
  endTurn: 'End turn',
  yourTurn: 'Your turn',
  turnOf: (name: string) => `${name} is playing`,
  out: 'Out of the game',
  cardsLeft: (n: number) => `${n} ${n === 1 ? 'card' : 'cards'} left`,
  inHand: (n: number) => `${n} ${n === 1 ? 'card' : 'cards'} in hand`,
  lives: (n: number, of: number) => `${n} of ${of} lives`,
  inFrontOf: (name: string) => `In front of ${name}`,
  inFrontOfYou: 'In front of you',
};
