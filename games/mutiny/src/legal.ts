import { createRng, type PlayerId } from '@mh-tabletop/platform';

import { RULES, TOO_MANY } from './content/acts';
import { crewOf, openTo, othersThan } from './state';
import { ACTS, CHARACTERS, type MutinyIntent, type MutinyState } from './types';

/** Whose answer the game waits for. */
export function activePlayers(s: MutinyState): readonly PlayerId[] {
  switch (s.step.kind) {
    case 'over':
      return [];
    case 'act':
    case 'exchange':
      return [s.turn];
    case 'prove':
    case 'lose':
      return [s.step.of];
    default:
      return s.step.waiting;
  }
}

function acts(s: MutinyState, player: PlayerId): MutinyIntent[] {
  const cells = s.cells[player] ?? 0;
  const step = s.asked;
  return ACTS.filter(
    (act) => cells >= RULES[act].cost && (cells < TOO_MANY || act === 'airlock'),
  ).flatMap((act): MutinyIntent[] => {
    if (!RULES[act].at) return [{ type: 'act', step, act }];
    // A turn may not be passed, so there has to be something to steal.
    return othersThan(s, player)
      .filter((at) => act !== 'steal' || (s.cells[at] ?? 0) > 0)
      .map((at) => ({ type: 'act', step, act, at }));
  });
}

/** Every way to keep `count` of `from` cards. */
function choices(from: number, count: number): number[][] {
  if (count === 0) return [[]];
  return Array.from({ length: from }, (_, last) => last).flatMap((last) =>
    choices(last, count - 1).map((rest) => [...rest, last]),
  );
}

export function legalIntents(s: MutinyState, player: PlayerId): MutinyIntent[] {
  if (!activePlayers(s).includes(player)) return [];
  const step = s.asked;
  const pass: MutinyIntent = { type: 'pass', step };
  switch (s.step.kind) {
    case 'over':
      return [];
    case 'pick':
      return CHARACTERS.map((who) => ({ type: 'pick', step, who }));
    case 'act':
      return acts(s, player);
    case 'claim':
      return [{ type: 'challenge', step, of: s.turn }, pass];
    case 'block':
      return [
        ...(s.play === null ? [] : RULES[s.play.act].stoppedBy).map(
          (who): MutinyIntent => ({ type: 'block', step, who }),
        ),
        pass,
      ];
    case 'doubt':
      return [
        ...openTo(s.play, player).map(
          ({ by }): MutinyIntent => ({ type: 'challenge', step, of: by }),
        ),
        pass,
      ];
    case 'prove': {
      const { who } = s.step;
      const no: MutinyIntent = { type: 'show', step, yes: false };
      return crewOf(s, player).some((card) => card.who === who)
        ? [{ type: 'show', step, yes: true }, no]
        : [no];
    }
    case 'lose':
      return (s.hands[player] ?? []).flatMap((c, card): MutinyIntent[] =>
        c.lost ? [] : [{ type: 'lose', step, card }],
      );
    case 'exchange': {
      const own = crewOf(s, player).length;
      return choices(own + s.step.drawn.length, own).map((cards) => ({
        type: 'keep',
        step,
        cards,
      }));
    }
  }
}

/**
 * For someone who is away: nothing is claimed, challenged or stopped in their
 * name, and what they hold is shown or kept. Only a forced choice is random.
 */
export function autoMove(s: MutinyState, player: PlayerId): MutinyIntent {
  const legal = legalIntents(s, player);
  const quiet = legal.find(
    (move) =>
      move.type === 'pass' ||
      (move.type === 'act' && move.act === 'income') ||
      move.type === 'show' ||
      move.type === 'keep',
  );
  const rng = createRng(`${s.seed}:away-${s.moves}-${player}`);
  return (
    quiet ?? legal[rng.int(Math.max(1, legal.length))] ?? { type: 'pass', step: s.asked }
  );
}
