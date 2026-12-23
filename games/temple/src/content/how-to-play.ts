/** The rules sheet. */
export const intro =
  'Adventurers are after the gold in an old temple. Some of them are guardians in disguise, and will do anything to protect it.';

export const who = {
  title: 'Who you are',
  adventurer: ['Adventurers', ' win when all the gold is found.'],
  guardian: [
    'Guardians',
    ' win when every fire is found, or when four rounds pass and there is still gold left.',
  ],
  secret: 'Your role stays secret until the game is over.',
} as const;

export const sections = [
  {
    title: 'Each round',
    lines: [
      'Everyone looks at their own chambers. Then they close and are mixed: you know what you have, but not which door hides it.',
      'Now say what you have, or what you want the others to believe. Lying is part of the game.',
    ],
  },
  {
    title: 'The key',
    lines: [
      'Whoever has the key opens one chamber of someone else, never their own. Then the key goes to the player whose chamber was opened.',
      'Everyone may give advice, but the player with the key decides.',
    ],
  },
  {
    title: 'End of a round',
    lines: [
      'A round is over after as many openings as there are players. The embers around the altar count them down.',
      'What was opened stays out of the game. The rest is mixed and dealt again, one chamber fewer for everyone: five, then four, three and two. A torch goes out after each round.',
      'Whoever has the key keeps it for the next round.',
    ],
  },
] as const;

export const many = {
  title: 'How many of each',
  columns: ['Players', 'Adven\u00adturers', 'Guard\u00adians', 'Gold', 'Fire', 'Empty'],
  spare:
    'With 3, 4, 7, 8 or 10 players there is one role more than there are players. It is put away and nobody sees it, so you can’t be sure how many guardians there are.',
} as const;

export const credits = 'Some sounds by Kenney.';
