/** The rules in short, as the table explains them. */
export const intro =
  'Build cottages, windmills and bridges on an island among the clouds. The first with 10 points in their own turn wins.';

export const costs = 'What you can build';
export const worth = {
  bridge: 'Leads to new places. It must touch a home or bridge of yours.',
  cottage: '1 point. Its gardens each give 1 good. No home may be one bridge away.',
  windmill: '2 points. Takes the place of a cottage, and its gardens each give 2.',
  card: 'Stormcallers, other cards to play, and landmarks worth 1 point.',
} as const;

export const sections = [
  {
    title: 'The start',
    lines: [
      'Everyone rolls, and the highest goes first; whoever ties rolls again. Then everyone places a cottage and a bridge beside it, then a second pair in the opposite order.',
      'Your second cottage brings one good from each garden around it.',
      'On the First flight island these are in place already.',
    ],
  },
  {
    title: 'Your turn',
    lines: [
      'Roll the dice. Every garden with that number gives its good to all who live around it.',
      'If the supply has too little of a good for everyone, nobody gets any. If only one player is due, they take what is left.',
      'Then trade and build as much as you like, in any order.',
      'You can play one card in your turn, even before you roll, but never one you just bought.',
    ],
  },
  {
    title: 'Trading',
    lines: [
      'Offer the others any goods for any goods. Only whoever’s turn it is trades; the rest can answer, or offer something of their own.',
      'The supply gives 1 good for 4 of a kind. At a harbour it gives 1 for any 3 of a kind, or 1 for 2 of the good on its sign.',
    ],
  },
  {
    title: 'A 7',
    lines: [
      'No garden gives anything. Whoever holds more than 7 goods gives back half, rounded down.',
      'You move the storm to another garden and take a good at random from someone who lives there. That garden gives nothing until the storm moves on.',
    ],
  },
  {
    title: 'Five or six players',
    lines: [
      'The island is larger, with two Hollow Isles, and turns go in pairs.',
      'After every turn, whoever sits three places on acts too: they build, play a card and trade with the supply, but they roll no dice and trade with nobody else. Then the dice go to the next player.',
      'You can win in either of the two.',
      'With five on the First flight island, the pearl cottages belong to nobody. They stay where they are.',
    ],
  },
  {
    title: 'Flares',
    lines: [
      'Hold your finger on a garden for a moment, or click it with the right mouse button: a flare goes up there for everyone to see. You can do this at any time.',
    ],
  },
  {
    title: 'Prizes',
    lines: [
      'The longest route is worth 2 points: at least 5 bridges in a row. Someone with a longer one takes it, and another player’s home breaks a route.',
      'The storm circle is worth 2 points: the first to play 3 Stormcallers gets it, until someone has played more.',
    ],
  },
  {
    title: 'The cards',
    lines: [
      'Stormcaller: move the storm and take a good, as on a 7. Nobody gives anything back.',
      'Bridge builders: build 2 bridges for free.',
      'Windfall: take any 2 goods from the supply.',
      'Gathering: name a good. Everyone gives you all they have of it.',
      'Landmarks stay hidden until they win you the game.',
    ],
  },
] as const;

export const credits = 'Sounds: Kenney (kenney.nl).';
