import type { PlayerId } from '@mh-tabletop/platform';

import { RULES, TOO_MANY } from '../content/acts';
import type { Act, Character, MutinyView } from '../types';

/** Whether the table waits for an answer of yours. */
export function isAsked({ you, turn, question }: MutinyView): boolean {
  if (you === null) return false;
  switch (question.kind) {
    case 'over':
      return false;
    case 'act':
    case 'exchange':
      return turn === you;
    case 'prove':
    case 'lose':
      return question.of === you;
    default:
      return question.waiting.includes(you);
  }
}

/** The first turn of two players, which begins with a cell less than the other has. */
export const startsWithLess = ({ players, happened }: MutinyView) =>
  players.length === 2 && happened.every(({ type }) => type === 'dealt');

/** Whether you really have `who`. */
export const youHave = ({ hand }: MutinyView, who: Character) =>
  hand?.some((card) => card.who === who && !card.lost) ?? false;

const isIn = ({ cards }: MutinyView, id: PlayerId) => cards[id]?.includes(null) ?? false;

const cellsOf = ({ cells }: MutinyView, id: PlayerId | null) =>
  id === null ? 0 : (cells[id] ?? 0);

export const mustUseAirlock = (view: MutinyView) => cellsOf(view, view.you) >= TOO_MANY;

/** Whom you can do `act` to. */
export const targetsOf = (view: MutinyView, act: Act): PlayerId[] =>
  RULES[act].at
    ? view.players.filter(
        (id) =>
          id !== view.you && isIn(view, id) && (act !== 'steal' || cellsOf(view, id) > 0),
      )
    : [];

export const canDo = (view: MutinyView, act: Act): boolean =>
  cellsOf(view, view.you) >= RULES[act].cost &&
  (act === 'airlock' || !mustUseAirlock(view)) &&
  (!RULES[act].at || targetsOf(view, act).length > 0);
