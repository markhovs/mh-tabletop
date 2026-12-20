/** The words on the table itself. */
export const words = {
  you: 'You',
  deck: 'Deck',
  discardPile: 'Discard pile',
  nothingDiscarded: 'Nothing discarded yet',
  hand: 'Your hand',
  onOffer: 'Cards to choose from',
  putDown: 'Put it down',
  aimAt: (name: string) => `Choose ${name}`,
  lookAt: (name: string) => `Look at ${name}`,
  out: 'Out of the game',
  won: 'Won',
  stillIn: 'Still in the game',
  whoWasWho: 'Who was who',
  cardsLeft: (n: number) => `${n} ${n === 1 ? 'card' : 'cards'} left`,
  inHand: (n: number) => `${n} ${n === 1 ? 'card' : 'cards'} in hand`,
  away: (n: number, inReach: boolean) =>
    `${n} ${n === 1 ? 'place' : 'places'} away, ${inReach ? 'within your reach' : 'out of reach'}`,
  lives: (n: number, of: number) => `${n} of ${of} lives`,
  inFrontOf: (name: string) => `In front of ${name}`,
  inFrontOfYou: 'In front of you',
  inFrontOfThem: 'In front of them',
  youAre: 'You are the',
  secretRole: 'Their role is a secret.',
  weapon: (range: number) =>
    `The weapon everyone starts with. Reaches ${range} ${range === 1 ? 'place' : 'places'}.`,
};
