import { cards } from './cards';
import { roles } from './roles';
import { weapon } from './weapon';

const { shot, dodge, beer, barrel, mustang, scope, repeater } = cards;

/** The rules sheet, in short. The cards, characters and roles are listed after it. */
export const howToPlay: readonly { title: string; lines: readonly string[] }[] = [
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
    ],
  },
];

export const lists = {
  roles: 'The roles',
  cards: 'All cards',
  characters: 'All characters',
};
