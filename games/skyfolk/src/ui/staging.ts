/** What is played on the table, and how the table looks meanwhile. */
import type { PlayerId } from '@mh-tabletop/platform';

import { COST, isLandmark, KITES, POINTS, partnerOf } from '../content';
import { minus, none, only, plus } from '../goods';
import { lengthOfAll } from '../pace';
import type { Goods, Happening, SkyfolkView, Throws } from '../types';
import { STEP_COST } from '../wonders';

/** What lies on the table and in front of everyone. */
export type Shown = Pick<
  SkyfolkView,
  | 'board'
  | 'bridges'
  | 'homes'
  | 'airships'
  | 'raider'
  | 'prizes'
  | 'gifts'
  | 'lanterns'
  | 'kept'
  | 'villages'
  | 'kites'
  | 'spare'
  | 'roosts'
  | 'prowler'
  | 'stormships'
  | 'wonders'
  | 'storm'
  | 'hand'
  | 'cards'
  | 'holds'
  | 'callers'
  | 'route'
  | 'circle'
  | 'points'
> & {
  /** Nobody's yet, while everyone throws for the first. */
  turn: PlayerId | null;
  /** In a large game, who acts right after this turn. */
  next: PlayerId | null;
  /** Who throws for the first turn, and what they threw, once it lies. */
  throws: { among: readonly PlayerId[]; thrown: Throws } | null;
  /** The dice of this turn, once they lie. */
  dice: readonly [number, number] | null;
  /** The game is won, and hidden points are among everyone's. */
  over: boolean;
};

export interface Step {
  /** Tells it apart from every other step of this game. */
  id: number;
  what: Happening;
  /** What led to it, and the table right before and after. */
  prior: Happening | null;
  after: Shown;
}

export interface Staging {
  /** The newest view that was received. */
  latest: SkyfolkView | null;
  shown: Shown | null;
  /** What is still to be played, the one that plays now first. */
  steps: readonly Step[];
  /** The newest question that everything leading up to it was shown for. */
  asked: string;
}

export const idle: Staging = { latest: null, shown: null, steps: [], asked: '' };

/** Whoever has more than this still to see sees how things are, not everything they missed. */
const MOST = 14;

/** Tells what is asked now apart from what was asked before. */
export const questionOf = ({ turns, step, talk: _, ...view }: SkyfolkView): string =>
  [
    turns,
    step.kind,
    'placed' in step ? step.placed : '',
    'left' in step ? step.left : '',
    'round' in step ? step.round : '',
    step.kind === 'board' ? view.total : '',
    step.kind === 'golden' ? Object.keys(step.owes).join() : '',
    step.kind === 'golden' && step.dice !== undefined,
  ].join('.');

/** The dice of the turn that is being played. */
function diceOf(happened: readonly Happening[]): Shown['dice'] {
  const last = happened.findLast(({ type }) => type === 'rolled' || type === 'turn');
  return last?.type === 'rolled' ? last.dice : null;
}

/** The table as a view says it is, for someone who just came. */
export const shownFrom = (view: SkyfolkView): Shown => ({
  board: view.board,
  bridges: view.bridges,
  homes: view.homes,
  storm: view.storm,
  ...(view.board.map === undefined
    ? {}
    : {
        airships: view.airships ?? {},
        raider: view.raider ?? null,
        prizes: view.prizes ?? {},
      }),
  ...(view.gifts === undefined
    ? {}
    : { gifts: view.gifts, lanterns: view.lanterns ?? {}, kept: view.kept ?? {} }),
  ...(view.villages === undefined
    ? {}
    : { villages: view.villages, kites: view.kites ?? {}, spare: view.spare ?? 0 }),
  ...(view.roosts === undefined
    ? {}
    : {
        roosts: view.roosts,
        prowler: view.prowler ?? null,
        stormships: view.stormships ?? [],
      }),
  ...(view.wonders === undefined ? {} : { wonders: view.wonders }),
  hand: view.hand,
  cards: view.cards,
  holds: view.holds,
  callers: view.callers,
  route: view.route,
  circle: view.circle,
  points: view.points,
  turn: view.step.kind === 'first' ? null : view.turn,
  next: view.turns === 0 ? null : partnerOf(view.players, view),
  throws:
    view.step.kind === 'first'
      ? { among: view.step.among, thrown: view.step.thrown }
      : null,
  dice: diceOf(view.happened),
  over: view.step.kind === 'over',
});

/** The table right after something happened, on the way to `view`. */
function roll(shown: Shown, what: Happening, view: SkyfolkView): Shown {
  /** Someone's goods change; only your own are known one by one. */
  const goods = (now: Shown, id: PlayerId, by: Goods): Shown => {
    const held = now.holds[id] ?? { goods: 0, cards: 0 };
    const sum = by.reduce((a, b) => a + b, 0);
    return {
      ...now,
      hand: id === view.you && now.hand !== null ? plus(now.hand, by) : now.hand,
      holds: { ...now.holds, [id]: { ...held, goods: held.goods + sum } },
    };
  };
  const score = (now: Shown, id: PlayerId | null, by: number): Shown =>
    id === null
      ? now
      : { ...now, points: { ...now.points, [id]: (now.points[id] ?? 0) + by } };
  const cards = (now: Shown, id: PlayerId, by: number): Shown => {
    const held = now.holds[id] ?? { goods: 0, cards: 0 };
    return {
      ...now,
      cards: id === view.you ? view.cards : now.cards,
      holds: { ...now.holds, [id]: { ...held, cards: held.cards + by } },
    };
  };
  const kites = (now: Shown, id: PlayerId, by: number): Shown => {
    const held = now.kites?.[id] ?? 0;
    const points = (count: number) => Math.floor(count / KITES.point);
    return score(
      { ...now, kites: { ...now.kites, [id]: held + by } },
      id,
      points(held + by) - points(held),
    );
  };
  switch (what.type) {
    case 'laid':
      return {
        ...shown,
        board: view.board,
        storm: view.storm,
        // Nobody has taken any of it yet.
        ...(view.gifts === undefined ? {} : { gifts: view.gifts }),
      };
    case 'threw':
      return {
        ...shown,
        turn: null,
        throws: {
          among: shown.throws?.among ?? view.players,
          thrown: { ...shown.throws?.thrown, [what.by]: what.dice },
        },
      };
    case 'tied':
      return { ...shown, turn: null, throws: { among: what.who, thrown: {} } };
    case 'first':
      return { ...shown, turn: what.by, throws: null };
    case 'turn':
      return {
        ...shown,
        turn: what.by,
        next: partnerOf(view.players, { turn: what.by, ...what }),
        dice: null,
      };
    case 'rolled':
      return { ...shown, dice: what.dice };
    case 'placed':
    case 'built': {
      const { by, at } = what;
      const paid =
        what.type === 'built' && !what.free
          ? goods(shown, by, minus(none(), COST[what.what]))
          : shown;
      if (what.what === 'bridge')
        return { ...paid, bridges: { ...paid.bridges, [at]: by } };
      if (what.what === 'airship')
        return { ...paid, airships: { ...paid.airships, [at]: by } };
      const windmill = what.what === 'windmill';
      return score(
        { ...paid, homes: { ...paid.homes, [at]: { by, windmill } } },
        by,
        windmill ? POINTS.windmill - POINTS.cottage : POINTS.cottage,
      );
    }
    case 'harbour': {
      const { board } = shown;
      const harbour = { edge: what.at, good: what.good };
      const placed = { ...board, harbours: [...board.harbours, harbour] };
      if (shown.kept === undefined) return { ...shown, board: placed };
      const kept = [...(shown.kept[what.by] ?? [])];
      kept.splice(kept.indexOf(what.good), 1);
      return { ...shown, board: placed, kept: { ...shown.kept, [what.by]: kept } };
    }
    case 'took': {
      const { by, gift } = what;
      const { [what.at]: _, ...gifts } = shown.gifts ?? {};
      const now = { ...shown, gifts };
      if (gift.kind === 'card') return cards(now, by, 1);
      if (gift.kind === 'harbour') {
        const kept = [...(now.kept?.[by] ?? []), gift.good];
        return { ...now, kept: { ...now.kept, [by]: kept } };
      }
      const lanterns = { ...now.lanterns, [by]: (now.lanterns?.[by] ?? 0) + 1 };
      return score({ ...now, lanterns }, by, POINTS.lantern);
    }
    case 'village': {
      const known = shown.villages?.[what.at];
      if (known === undefined) return shown;
      const village = {
        ...known,
        left: known.left - Number(what.kite),
        with: [...known.with, what.by],
      };
      const now = { ...shown, villages: { ...shown.villages, [what.at]: village } };
      return what.kite ? kites(now, what.by, 1) : now;
    }
    case 'kites': {
      let now = shown;
      for (const { at, to, spare } of what.from) {
        const known = now.villages?.[at];
        if (known === undefined) continue;
        const village = { ...known, left: known.left - to.length + spare };
        now = {
          ...now,
          villages: { ...now.villages, [at]: village },
          spare: (now.spare ?? 0) - spare,
        };
        for (const id of to) now = kites(now, id, 1);
      }
      return now;
    }
    case 'sailed': {
      const { [what.from]: _, ...airships } = shown.airships ?? {};
      const now = { ...shown, airships: { ...airships, [what.to]: what.by } };
      const { stormships } = shown;
      return stormships === undefined
        ? now
        : {
            ...now,
            stormships: stormships.map((at) => (at === what.from ? what.to : at)),
          };
    }
    case 'prowled':
      return { ...shown, prowler: what.way?.at(-1) ?? null };
    case 'raided':
      // Whoever may not know which still sees how many.
      return goods(shown, what.who, minus(none(), what.lost ?? only(0, what.count)));
    case 'armed':
      return { ...shown, stormships: [...(shown.stormships ?? []), what.at] };
    case 'attacked': {
      const { by, lost, lairs } = what;
      const roost = shown.roosts?.[by];
      return {
        ...shown,
        airships: Object.fromEntries(
          Object.entries(shown.airships ?? {}).filter(
            ([edge]) => !lost.includes(Number(edge)),
          ),
        ),
        stormships: (shown.stormships ?? []).filter((edge) => !lost.includes(edge)),
        ...(roost && { roosts: { ...shown.roosts, [by]: { ...roost, lairs } } }),
      };
    }
    case 'freed': {
      const homes = { ...shown.homes, [what.at]: { by: what.by, windmill: false } };
      return score({ ...shown, homes }, what.by, POINTS.cottage);
    }
    case 'claimed':
      return {
        ...shown,
        wonders: { ...shown.wonders, [what.wonder]: { by: what.by, level: 0 } },
      };
    case 'raised': {
      const { by, wonder, level } = what;
      const paid = goods(shown, by, minus(none(), STEP_COST[wonder]));
      return { ...paid, wonders: { ...paid.wonders, [wonder]: { by, level } } };
    }
    case 'found': {
      const { board } = shown;
      const gardens = board.gardens.with(what.at, what.garden);
      return { ...shown, board: { ...board, gardens } };
    }
    case 'shore':
      return score(
        { ...shown, prizes: { ...shown.prizes, [what.at]: what.points } },
        what.by,
        what.points,
      );
    case 'raider':
      return { ...shown, raider: what.to };
    case 'goods':
      return goods(shown, what.to, what.goods);
    case 'harvest':
      return Object.entries(what.got).reduce(
        (now, [id, got]) => goods(now, id, got),
        shown,
      );
    case 'returned':
      return goods(shown, what.by, minus(none(), what.goods));
    case 'storm':
      return { ...shown, storm: what.to };
    case 'stolen': {
      if (what.kite) return kites(kites(shown, what.from, -1), what.by, 1);
      // Whoever may not know which still sees that it is one.
      const one = only(what.good ?? 0);
      return goods(goods(shown, what.from, minus(none(), one)), what.by, one);
    }
    case 'bought':
      return cards(goods(shown, what.by, minus(none(), COST.card)), what.by, 1);
    case 'played': {
      // Against raiders they arm an airship, and nobody counts them.
      const counts = what.card === 'stormcaller' && shown.roosts === undefined;
      const callers = {
        ...shown.callers,
        [what.by]: (shown.callers[what.by] ?? 0) + (counts ? 1 : 0),
      };
      return cards({ ...shown, callers }, what.by, -1);
    }
    case 'windfall':
      return goods(shown, what.by, what.goods);
    case 'gathered':
      return Object.entries(what.from).reduce(
        (now, [id, n]) =>
          goods(goods(now, id, only(what.good, -n)), what.by, only(what.good, n)),
        shown,
      );
    case 'traded': {
      const now = goods(shown, what.by, what.trade);
      return what.with === null ? now : goods(now, what.with, minus(none(), what.trade));
    }
    case 'route':
      return {
        ...score(score(shown, shown.route, -POINTS.route), what.to, POINTS.route),
        route: what.to,
      };
    case 'circle':
      return {
        ...score(score(shown, shown.circle, -POINTS.circle), what.to, POINTS.circle),
        circle: what.to,
      };
    case 'won':
      return shown;
  }
}

/** What happened between two views of a game; `null` when it can't be told. */
function between(before: SkyfolkView, after: SkyfolkView): Happening[] | null {
  const news = after.total - before.total;
  if (news < 0 || news > MOST) return null;
  return news === 0 ? [] : after.happened.slice(-news);
}

/** How long everything between two views takes, in ms. */
export const playTime = (before: SkyfolkView, after: SkyfolkView): number =>
  lengthOfAll(between(before, after) ?? []);

export function receive(staging: Staging, view: SkyfolkView): Staging {
  const { latest, shown, steps, asked } = staging;
  if (latest === view) return staging;
  const news = latest === null ? null : between(latest, view);
  // Many small moves at once are as much to miss as a big one: a page that was asleep.
  const tooMuch = news !== null && news.length > 0 && steps.length + news.length > MOST;
  if (latest === null || shown === null || news === null || tooMuch)
    return { latest: view, shown: shownFrom(view), steps: [], asked: questionOf(view) };
  if (news.length === 0) {
    const last = steps.at(-1);
    return last === undefined
      ? { latest: view, shown: shownFrom(view), steps, asked: questionOf(view) }
      : {
          latest: view,
          shown,
          asked,
          steps: [...steps.slice(0, -1), { ...last, after: shownFrom(view) }],
        };
  }
  const more: Step[] = [];
  const first = view.total - news.length;
  let now = steps.at(-1)?.after ?? shown;
  let prior = steps.at(-1)?.what ?? latest.happened.at(-1) ?? null;
  for (const [i, what] of news.entries()) {
    now = i === news.length - 1 ? shownFrom(view) : roll(now, what, view);
    more.push({ id: first + i, what, prior, after: now });
    prior = what;
  }
  return { latest: view, shown, steps: [...steps, ...more], asked };
}

/** What the first step changes is on the table already, all of it or some. */
export function land(
  staging: Staging,
  id: number,
  parts: readonly (keyof Shown)[] | null,
): Staging {
  const [now] = staging.steps;
  if (now?.id !== id || staging.shown === null) return staging;
  const landed =
    parts === null
      ? now.after
      : Object.fromEntries(parts.map((part) => [part, now.after[part]]));
  return { ...staging, shown: { ...staging.shown, ...landed } };
}

/** The first step was played. */
export function finish(staging: Staging, id: number): Staging {
  const [now, ...rest] = staging.steps;
  if (now?.id !== id) return staging;
  const { latest } = staging;
  const asked = rest.length === 0 && latest !== null ? questionOf(latest) : staging.asked;
  return { ...staging, shown: now.after, steps: rest, asked };
}

/** Whether what leads up to the question was shown, so it can be answered. */
export const isOpen = ({ asked }: Staging, view: SkyfolkView) =>
  asked === questionOf(view);

/** The points someone is seen with; you also count what only you know. */
export const pointsSeen = (
  { points, cards, over }: Pick<Shown, 'points' | 'cards' | 'over'>,
  id: PlayerId,
  you: PlayerId | null,
): number =>
  (points[id] ?? 0) +
  (id === you && !over
    ? (cards ?? []).filter(({ kind }) => isLandmark(kind)).length * POINTS.landmark
    : 0);
