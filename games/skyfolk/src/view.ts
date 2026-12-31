import type { PlayerId } from '@mh-tabletop/platform';

import { ALL_GOODS, none, total } from './goods';
import { goalOf, handOf, landmarksOf, openPoints, pointsOf, supplyOf } from './state';
import type { Goods, Happening, SkyfolkState, SkyfolkView } from './types';

/** Only the two it is about know what was stolen, and one alone what the raiders took. */
const seenBy =
  (viewer: PlayerId | null) =>
  (what: Happening): Happening => {
    if (what.type === 'stolen' && what.by !== viewer && what.from !== viewer)
      return { ...what, good: null };
    if (what.type === 'raided' && what.who !== viewer) return { ...what, lost: null };
    return what;
  };

/** The supply is there to take from, not to count. */
function stockOf(s: SkyfolkState): Goods {
  const supply = supplyOf(s);
  const stock = none();
  // Whoever chooses at the golden gardens may count it.
  if (s.step.kind === 'golden' && s.step.dice === undefined) return supply;
  for (const good of ALL_GOODS) stock[good] = Math.min(2, supply[good]);
  return stock;
}

export function viewFor(s: SkyfolkState, viewer: PlayerId | null): SkyfolkView {
  const over = s.step.kind === 'over';
  const each = <T>(what: (p: PlayerId) => T): Record<PlayerId, T> =>
    Object.fromEntries(s.players.map((p) => [p, what(p)]));
  const cards = viewer === null ? undefined : s.cards[viewer];
  return structuredClone({
    you: viewer,
    host: s.host,
    players: s.players,
    board: s.board,
    bridges: s.bridges,
    homes: s.homes,
    storm: s.storm,
    ...(s.board.map === undefined
      ? {}
      : { airships: s.airships ?? {}, raider: s.raider ?? null, prizes: s.prizes ?? {} }),
    ...(s.gifts === undefined
      ? {}
      : { gifts: s.gifts, lanterns: s.lanterns ?? {}, kept: s.kept ?? {} }),
    ...(s.villages === undefined
      ? {}
      : { villages: s.villages, kites: s.kites ?? {}, spare: s.spare ?? 0 }),
    ...(s.roosts === undefined
      ? {}
      : {
          roosts: s.roosts,
          prowler: s.prowler ?? null,
          stormships: s.stormships ?? [],
        }),
    ...(s.wonders === undefined ? {} : { wonders: s.wonders }),
    hand: viewer === null ? null : (s.hands[viewer] ?? null),
    cards: cards?.map(({ kind, turn }) => ({ kind, fresh: turn === s.turns })) ?? null,
    holds: each((p) => ({
      goods: total(handOf(s, p)),
      cards: s.cards[p]?.length ?? 0,
    })),
    callers: s.callers,
    route: s.route,
    circle: s.circle,
    points: each((p) => (over ? pointsOf(s, p) : openPoints(s, p))),
    landmarks: over ? each((p) => landmarksOf(s, p)) : null,
    turn: s.turn,
    turns: s.turns,
    second: s.second ?? false,
    rolled: s.rolled,
    carded: s.carded,
    // Who has chosen is no secret, only what.
    step:
      s.step.kind === 'golden'
        ? {
            ...s.step,
            owes: Object.fromEntries(
              Object.entries(s.step.owes).filter(([p]) => s.picks?.[p] === undefined),
            ),
          }
        : s.step,
    pick: viewer === null ? null : (s.picks?.[viewer] ?? null),
    fleet: s.fleet ?? { built: [], moved: false },
    goal: goalOf(s),
    talk: s.talk,
    stock: stockOf(s),
    deck: s.deck.length,
    happened: s.happened.map(seenBy(viewer)),
    total: s.total,
  });
}
