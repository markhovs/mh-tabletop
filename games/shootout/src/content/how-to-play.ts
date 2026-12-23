import { cards } from './cards';
import { eventDecks, events } from './events';
import { roles } from './roles';
import { weapon } from './weapon';

const { shot, dodge, beer, barrel, mustang, scope, repeater, jail, dynamite } = cards;

type Section = { title: string; lines: readonly string[] };

const role = (id: keyof typeof roles) => roles[id].name.toLowerCase();
/** Names in a sentence: "A, B and C". */
const together = (names: readonly string[]) =>
  names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
const names = (ids: readonly (keyof typeof cards)[]) =>
  together(ids.map((id) => cards[id].name));

/** The base game, in short. Its roles, cards and characters are listed after it. */
const basics: readonly Section[] = [
  {
    title: 'The idea',
    lines: [
      `Everyone has a secret role. Only the ${roles.sheriff.name.toLowerCase()} is known, by the star.`,
      'Work out who is on your side, and shoot the others before they shoot you.',
    ],
  },
  {
    title: 'Your turn',
    lines: [
      'You draw two cards.',
      `Play as many cards as you like, but only one ${shot.name}.`,
      'Then you discard until you hold no more cards than you have lives.',
      'Ended too soon? Until you discard, you can keep playing.',
      'Not sure what someone just played? Tap the discard pile to read the last few cards.',
    ],
  },
  {
    title: 'Who you can hit',
    lines: [
      'The scope on a poster says how many places away someone is, the shorter way around the table. Whoever is out doesn’t count.',
      `A ${shot.name} reaches as far as your weapon. Everyone starts with a ${weapon.name}, which reaches ${weapon.range}. The scope turns red for those you can hit.`,
      `A ${mustang.name} puts you one place further away for everyone else. A ${scope.name} brings everyone one place closer to you.`,
    ],
  },
  {
    title: 'When you are shot at',
    lines: [
      `Play a ${dodge.name}, or lose a life. With a ${barrel.name} in front of you, you may flip a card first: on a heart, the shot misses.`,
      `If it costs your last life, a ${beer.name} saves you, unless only two players are left.`,
    ],
  },
  {
    title: 'Flipping a card',
    lines: [
      `Some cards make you flip the top card of the deck: a ${barrel.name} when you are shot at, and ${jail.name} or ${dynamite.name} when your turn starts.`,
      'Only the suit and value in its corner count. Then it goes onto the discard pile.',
    ],
  },
  {
    title: 'Cards in front of you',
    lines: [
      'Green cards stay on the table until someone takes them or makes you discard them.',
      `You can have one weapon, and one of each other card. A new weapon replaces the old one. With a ${repeater.name} you may play any number of ${shot.name} cards.`,
    ],
  },
  {
    title: 'When someone goes out',
    lines: [
      'Their role is revealed and their cards are discarded.',
      `Whoever puts out an ${roles.outlaw.name.toLowerCase()} draws three cards.`,
      `If the ${roles.sheriff.name.toLowerCase()} puts out a ${roles.deputy.name.toLowerCase()}, the ${roles.sheriff.name.toLowerCase()} loses every card.`,
      'Going out in a duel you began yourself counts for nobody.',
    ],
  },
];

/** What Cowtown changes and adds, for those who know the base game. */
const cowtown: readonly Section[] = [
  {
    title: 'Three to eight',
    lines: [
      `Three play without a ${role('sheriff')}: a ${role('deputy')}, an ${role('outlaw')} and a ${role('renegade')}, and everyone knows who is who. The ${role('deputy')} begins.`,
      `The ${role('deputy')} is after the ${role('renegade')}, the ${role('renegade')} after the ${role('outlaw')}, and the ${role('outlaw')} after the ${role('deputy')}. Put out the one you are after yourself and you win at once. If someone else does, be the last one standing. Whoever puts anyone out draws three cards.`,
      `Eight play with two ${role('renegade')}s. Only a ${role('renegade')} left alone at the end wins.`,
    ],
  },
  {
    title: 'Cards played with another',
    lines: [
      `${names(['brawl', 'honky-tonk', 'long-shot', 'tequila', 'whisky'])} are each played together with a second card from your hand, any card, which is discarded with it.`,
    ],
  },
  {
    title: 'Blue cards',
    lines: [
      'Blue cards are laid in front of you like green ones, but used later: you discard one to use it, though not on the turn you lay it. Until then an hourglass shows on it.',
      `${names(['bible', 'iron-plate', 'sombrero', 'ten-gallon-hat'])} cancel a shot aimed at you, also when it isn’t your turn. The others are used on your own turn.`,
    ],
  },
  {
    title: 'Shots that aren’t a Shot card',
    lines: [
      `${names(['punch', 'long-shot'])}, the blue guns and some characters shoot without a ${shot.name} card. They aren’t your one ${shot.name} of the turn, and one ${dodge.name} cancels them, whoever fires.`,
    ],
  },
  {
    title: 'Abilities you use',
    lines: [
      'Some characters have an ability they use on their turn, with the button beside End turn.',
    ],
  },
];

/** How events work. Each is listed after it, by the deck it comes in. */
const rounds: readonly Section[] = [
  {
    title: 'An event each round',
    lines: [
      `The first round is played without one. From then on, every time it is the ${role('sheriff')}’s turn again a new event arrives, and it is in force until the next one does. If the ${role('sheriff')} isn’t in the game, it arrives before whoever began, or the next one still in.`,
      'It lies beside the deck, and the one that comes after it looks out from under it. Tap it to read both.',
      `The last event of a deck stays until the game is over: ${events.twelve.name} in ${eventDecks.town}, ${events['full-hand'].name} in ${eventDecks.wild}.`,
    ],
  },
  {
    title: 'The decks',
    lines: [
      `Play with ${eventDecks.town}, with ${eventDecks.wild}, or with both mixed: then twelve events of the two decks come, and one of the two last ones.`,
      `With ${eventDecks.town}, everyone has a second character for ${events['fresh-start'].name}. Look at a player to see theirs.`,
    ],
  },
];

/** The rulebook: the base game first, then a chapter for each set that can be added to it. */
export const chapters = {
  base: { title: 'The game', sections: basics },
  cowtown: {
    title: 'Cowtown',
    intro:
      'More characters and cards, and games for three to eight. The host switches it on in the table settings.',
    sections: cowtown,
    copies: 'It also adds sixteen more copies of cards from the base game.',
  },
  events: {
    title: 'Events',
    intro:
      'Something happens in town every round, and the rules change with it. The host chooses a deck in the table settings.',
    sections: rounds,
  },
  /** On the chapter of a set the table plays with. */
  played: 'Played at this table',
} as const;

/** Who made the recordings heard at the table. */
export const credits =
  'Sounds: the guns from The Free Firearm Sound Library, everything else from Kenney. Both free to use (CC0).';

export const lists = {
  roles: 'The roles',
  cards: 'The cards',
  characters: 'The characters',
  /** A set's own, in its chapter. */
  setCards: (set: string) => `${set}’s cards`,
  setCharacters: (set: string) => `${set}’s characters`,
};
