import { type ApplyResult, createRng, type PlayerId } from '@mh-tabletop/platform';

import { ROUNDS } from './content/setup';
import { dealRound, isLooking } from './state';
import type { Counts, Ending, TempleIntent, TempleState } from './types';

const fail = (code: string, message: string): ApplyResult<TempleState> => ({
  ok: false,
  error: { code, message },
});

function endingOf(found: Counts, total: Counts, roundsLeft: boolean): Ending | null {
  if (found.gold === total.gold) return { side: 'adventurer', why: 'gold' };
  if (found.fire === total.fire) return { side: 'guardian', why: 'fire' };
  return roundsLeft ? null : { side: 'guardian', why: 'time' };
}

export function apply(
  s: TempleState,
  player: PlayerId,
  intent: TempleIntent,
): ApplyResult<TempleState> {
  if (s.over !== null) return fail('finished', 'The game is over.');
  if (!s.players.includes(player))
    return fail('not_playing', 'You are not in this game.');
  if (intent.type === 'ready') {
    if (s.ready.includes(player)) return fail('already_ready', 'You are ready already.');
    return {
      ok: true,
      state: { ...s, ready: [...s.ready, player], moves: s.moves + 1 },
    };
  }

  const { of, door: at } = intent;
  if (isLooking(s))
    return fail('still_looking', 'Not everyone is done looking at their chambers.');
  if (player !== s.key) return fail('no_key', 'Someone else has the key.');
  if (of === player) return fail('own_chamber', 'You can’t open a chamber of your own.');
  const door = s.players.includes(of) ? s.doors[of]?.[at] : undefined;
  if (door === undefined) return fail('no_such_door', 'There is no such chamber.');
  if (door.open) return fail('already_open', 'That chamber is open already.');

  const found = { ...s.found, [door.holds]: s.found[door.holds] + 1 };
  const left = s.left - 1;
  const over = endingOf(found, s.total, left > 0 || s.round < ROUNDS.length);
  const next: TempleState = {
    ...s,
    doors: {
      ...s.doors,
      [of]: (s.doors[of] ?? []).map((d, i) => (i === at ? { ...d, open: true } : d)),
    },
    key: of,
    left,
    found,
    opened: [
      ...s.opened,
      { round: s.round, by: player, of, door: at, found: door.holds },
    ],
    over,
    moves: s.moves + 1,
  };
  if (over !== null || left > 0) return { ok: true, state: next };
  const round = s.round + 1;
  return {
    ok: true,
    state: {
      ...next,
      round,
      doors: dealRound(s.players, { ...next, round }),
      ready: [],
      left: s.players.length,
    },
  };
}

export function legalIntents(s: TempleState, player: PlayerId): TempleIntent[] {
  if (s.over !== null || !s.players.includes(player)) return [];
  if (isLooking(s)) return s.ready.includes(player) ? [] : [{ type: 'ready' }];
  if (player !== s.key) return [];
  return s.players
    .filter((of) => of !== player)
    .flatMap((of) =>
      (s.doors[of] ?? []).flatMap((door, at) =>
        door.open ? [] : [{ type: 'open' as const, of, door: at }],
      ),
    );
}

/** For someone who is away: a chamber picked blindly, as anyone would have to. */
export function autoMove(s: TempleState, player: PlayerId): TempleIntent {
  const legal = legalIntents(s, player);
  const rng = createRng(`${s.seed}:away-${s.moves}`);
  return legal[rng.int(Math.max(1, legal.length))] ?? { type: 'ready' };
}
