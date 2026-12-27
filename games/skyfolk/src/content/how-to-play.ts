/** The rules in short, as the table explains them. */
export const intro =
  'Build cottages, windmills and bridges on an island among the clouds. The first with 10 points in their own turn wins; the maps of the open sky take more.';

export const costs = 'What you can build';
export const worth = {
  bridge: 'Leads to new places. It must touch a home or bridge of yours.',
  airship:
    'Only on the open sky maps. It flies along a coast or between islands, and begins at a home or airship of yours. A place has a bridge or an airship, never both.',
  cottage: '1 point. Its gardens each give 1 good. No home may be one bridge away.',
  windmill: '2 points. Takes the place of a cottage, and its gardens each give 2.',
  card: 'Stormcallers, other cards to play, and landmarks worth 1 point.',
} as const;

export const sections = [
  {
    title: 'The start',
    lines: [
      'Everyone rolls, and the highest goes first; whoever ties rolls again. Then everyone places a cottage and a bridge beside it, then a second pair in the opposite order. On the open sky it can be an airship in place of the bridge.',
      'Your second cottage brings one good from each garden around it.',
      'On the First flight island these are in place already, but not on the maps of the open sky.',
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
    title: 'The open sky',
    lines: [
      'The host can choose one of five maps with more islands. On them airships count for the longest route, and the storm has company: the raider.',
      'A route goes from a bridge to an airship only through a home of yours.',
      'Once a turn you may move one airship, before or after building. It has to be the last of its line, and not one you built this turn. A circle of airships can open too: anywhere if it touches no home of yours, or beside the one home it starts and ends at.',
      'On a 7 or with a Stormcaller you move the storm or the raider. The raider goes to a piece of open sky and takes a good at random from someone with an airship beside it. Nobody builds or moves an airship there while it stays. You can also send it off the map, where it takes nothing.',
      'A golden garden gives goods of your choice: 1 for a cottage, 2 for a windmill. Everyone chooses at the same time, and nobody sees what the others take until all have chosen. If the supply then has too little of a good for everyone, nobody gets any of it, as always.',
      'Bridge builders can also be airships, or one of each.',
    ],
  },
  {
    title: 'The maps of the open sky',
    lines: [
      'New shores: 14 points win. Everyone begins on the main island. Your first home on each of the small islands brings 2 more.',
      'Scattered isles: 13 points win. Everyone begins on one or two islands, and your first home on any other brings 2 more.',
      'Cloud islands: 12 points win. A bridge or airship that reaches the clouds opens them. If there is a garden, you get one good of it at once.',
      'Past the Hollows: 14 points win. Everyone begins on the main island. Your first home on each small island, or on the strip behind the Hollow Isles, brings 2 more.',
      'Unknown sky: 12 points win. The sky is different every time, and everyone places the harbours in turn before the first cottages. Your first home on each new island brings 1 more.',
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
      'The longest route is worth 2 points: at least 5 bridges or airships in a row. Someone with a longer one takes it, and another player’s home breaks a route.',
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
