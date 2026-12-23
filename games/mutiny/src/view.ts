import type { PlayerId } from '@mh-tabletop/platform';

import type { MutinyState, MutinyView, Question, Step } from './types';

function questionOf(step: Step): Question {
  switch (step.kind) {
    case 'exchange':
    case 'act':
    case 'over':
      return { kind: step.kind };
    case 'lose':
      return { kind: 'lose', of: step.of, why: step.why };
    case 'prove':
      return { ...step };
    default:
      return { kind: step.kind, waiting: [...step.waiting] };
  }
}

/** What someone may see: their own crew, and of everyone else's only who was lost. */
export function viewFor(s: MutinyState, viewer: PlayerId | null): MutinyView {
  const hand = viewer === null ? undefined : s.hands[viewer];
  return {
    you: viewer,
    players: [...s.players],
    hand: hand?.map((card) => ({ ...card })) ?? null,
    cards: Object.fromEntries(
      s.players.map((p) => [
        p,
        (s.hands[p] ?? []).map((card) => (card.lost ? card.who : null)),
      ]),
    ),
    cells: { ...s.cells },
    turn: s.turn,
    play: s.play && { ...s.play, blocks: s.play.blocks.map((b) => ({ ...b })) },
    question: questionOf(s.step),
    asked: s.asked,
    drawn: s.step.kind === 'exchange' && viewer === s.turn ? [...s.step.drawn] : null,
    happened: s.happened.map((what) => ({ ...what })),
  };
}
