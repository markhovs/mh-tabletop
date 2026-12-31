import type { PlayerId } from '@mh-tabletop/platform';

import { NOBODY } from './content';
import { minus, none, only, plus, total } from './goods';
import { homesOf, neighbours } from './island';
import { allStormshipsOf, canAttack, lineOf, stormshipsOf } from './lines';
import { cornerAt, edgeAt, placeOf, planOf } from './maps';
import { chance, handOf, randomGood, supplyOf, tell } from './state';
import type { Goods, Roost, SkyfolkState } from './types';

/** How many lairs the raiders have at each roost. */
export const LAIRS = 3;

/** Gives everyone one of the places on the map: a home, an airship, and a roost to win back. */
export function takeCrews(s: SkyfolkState, order: readonly PlayerId[]): void {
  const { map } = s.board;
  const raids = planOf(map)?.raids;
  if (map === undefined || raids === undefined) return;
  const roosts: Record<PlayerId, Roost> = {};
  raids.crews.slice(0, order.length).forEach(({ home, ship, landing, roost }, i) => {
    const p = order[i] ?? NOBODY;
    s.homes[cornerAt(map, home)] = { by: p, windmill: false };
    s.airships = { ...s.airships, [edgeAt(map, ship)]: p };
    roosts[p] = {
      at: cornerAt(map, roost),
      landing: cornerAt(map, landing),
      lairs: LAIRS,
    };
  });
  s.roosts = roosts;
  s.stormships = [];
  s.prowler = placeOf(map, raids.route[0] ?? []);
}

/**
 * After every roll the raiders' fleet flies on by the lower of the dice, and attacks
 * whoever lives where it stops. Whoever drives it off may choose this many goods.
 */
export function prowl(
  s: SkyfolkState,
  dice: readonly [number, number],
): Record<PlayerId, number> {
  const { map } = s.board;
  const raids = planOf(map)?.raids;
  const { prowler = null } = s;
  if (map === undefined || raids === undefined || prowler === null) return {};
  const strength = Math.min(...dice);
  const route = raids.route.map((place) => placeOf(map, place));
  const from = route.indexOf(prowler);
  const way = Array.from(
    { length: strength },
    (_, i) => route[(from + i + 1) % route.length] ?? prowler,
  );
  const to = way.at(-1) ?? prowler;
  s.prowler = to;
  tell(s, { type: 'prowled', way });
  if (raids.calm !== undefined && to === placeOf(map, raids.calm)) return {};
  const there = neighbours(s, to);
  const owes: Record<PlayerId, number> = {};
  for (const who of s.players.filter((p) => there.includes(p))) {
    const against = allStormshipsOf(s, who).length;
    const count = strength > against ? 1 + homesOf(s, who, true).length : 0;
    const lost = loseGoods(s, who, count);
    tell(s, { type: 'raided', who, strength, against, count: total(lost), lost });
    if (strength < against) owes[who] = 1;
  }
  return total(supplyOf(s)) > 0 ? owes : {};
}

/** Takes so many goods out of someone's hand by chance, as far as they have them. */
function loseGoods(s: SkyfolkState, p: PlayerId, count: number): Goods {
  const rng = chance(s, `raid-${p}`);
  let lost = none();
  for (let i = 0; i < count; i++) {
    const good = randomGood(rng, minus(handOf(s, p), lost));
    if (good !== null) lost = plus(lost, only(good));
  }
  s.hands[p] = minus(handOf(s, p), lost);
  return lost;
}

/**
 * One die for the raiders against the stormships in someone's line: more of those drive
 * them out of a lair; otherwise it costs the airships nearest to the roost.
 */
export function attackRoost(s: SkyfolkState, p: PlayerId): void {
  const roost = s.roosts?.[p];
  const line = lineOf(s, p);
  if (roost === undefined || line === null || !canAttack(s, p)) return;
  const strength = 1 + chance(s, 'attack').int(6);
  const against = stormshipsOf(s, p).length;
  const lost = against > strength ? [] : line.edges.slice(against === strength ? -1 : -2);
  const lairs = roost.lairs - (against > strength ? 1 : 0);
  s.airships = Object.fromEntries(
    Object.entries(s.airships ?? {}).filter(([edge]) => !lost.includes(Number(edge))),
  );
  s.stormships = (s.stormships ?? []).filter((edge) => !lost.includes(edge));
  s.roosts = { ...s.roosts, [p]: { ...roost, lairs } };
  const { at } = roost;
  tell(s, { type: 'attacked', by: p, at, strength, against, lairs, lost });
  if (lairs > 0) return;
  s.homes[at] = { by: p, windmill: false };
  tell(s, { type: 'freed', by: p, at });
  if (Object.values(s.roosts).some((other) => other.lairs > 0)) return;
  s.prowler = null;
  tell(s, { type: 'prowled', way: null });
}
