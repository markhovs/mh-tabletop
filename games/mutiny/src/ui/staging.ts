/** What is played on the table, and how the table looks meanwhile. */
import type { PlayerId } from '@mh-tabletop/platform';

import { RULES } from '../content/acts';
import { lengthOfAll } from '../pace';
import type { Act, Card, Character, Happening, MutinyView } from '../types';

/** Someone who says who they are, as a hologram on the table. */
export interface Claim {
  by: PlayerId;
  who: Character;
  /** What they do with it; `null` when they stop something. */
  does: { act: Act; at: PlayerId | null } | null;
}

/** What is on the table and in front of everyone. */
export interface Shown {
  cells: Readonly<Record<PlayerId, number>>;
  cards: Readonly<Record<PlayerId, readonly (Character | null)[]>>;
  hand: readonly Card[] | null;
  turn: PlayerId;
  claims: readonly Claim[];
}

export interface Step {
  /** Tells it apart from every other step of this game. */
  id: number;
  what: Happening;
  after: Shown;
}

export interface Staging {
  /** The newest view that was received. */
  latest: MutinyView | null;
  shown: Shown;
  /** What is still to be played, the one that plays now first. */
  steps: readonly Step[];
  /** The newest question that everything leading up to it was shown for. */
  asked: number;
}

const NOTHING: Shown = { cells: {}, cards: {}, hand: null, turn: '', claims: [] };
export const idle: Staging = { latest: null, shown: NOTHING, steps: [], asked: -1 };

/** Whoever missed more than this sees how things are, not everything they missed. */
const MOST = 12;

/** How the end of the game takes the stage, in ms, before the result does. */
export const endingTime = () => 3_600;

const claimsOf = ({ play }: MutinyView): Claim[] => {
  if (play === null) return [];
  const { act, at, by, blocks } = play;
  const { who } = RULES[act];
  return [
    ...(who === null ? [] : [{ by, who, does: { act, at } }]),
    ...blocks.map((block) => ({ by: block.by, who: block.who, does: null })),
  ];
};

/** The table as a view says it is, for someone who just came. */
export const shownFrom = (view: MutinyView): Shown => ({
  cells: view.cells,
  cards: view.cards,
  hand: view.hand,
  turn: view.turn,
  claims: claimsOf(view),
});

/** Your own cards after one was swapped: the new ones, lost only where that was shown. */
const swapped = (shown: Shown, { hand }: MutinyView) =>
  hand?.map((card, i) => ({ ...card, lost: shown.hand?.[i]?.lost ?? card.lost })) ?? null;

/** The table right after something happened, on the way to `view`. */
function roll(shown: Shown, what: Happening, view: MutinyView): Shown {
  const add = (id: PlayerId, cells: number) => ({
    ...shown.cells,
    [id]: (shown.cells[id] ?? 0) + cells,
  });
  switch (what.type) {
    case 'act': {
      const { by, act, at, paid } = what;
      const { who } = RULES[act];
      return {
        ...shown,
        cells: add(by, -paid),
        claims: who === null ? [] : [{ by, who, does: { act, at } }],
      };
    }
    case 'block':
      return {
        ...shown,
        claims: [...shown.claims, { by: what.by, who: what.who, does: null }],
      };
    case 'proof': {
      const { of, shown: wasTrue } = what;
      return {
        ...shown,
        // A block that was true still stands; every other claim has done its work.
        claims: shown.claims.filter(
          ({ by, does }) => by !== of || (wasTrue && does === null),
        ),
        hand: wasTrue && of === view.you ? swapped(shown, view) : shown.hand,
      };
    }
    case 'refund':
    case 'gain':
      return { ...shown, cells: add(what.to, what.cells), claims: [] };
    case 'stolen':
      return {
        ...shown,
        cells: {
          ...add(what.by, what.cells),
          [what.from]: add(what.from, -what.cells)[what.from] ?? 0,
        },
        claims: [],
      };
    case 'blocked':
    case 'draw':
      return { ...shown, claims: [] };
    case 'exchanged':
      return { ...shown, hand: what.by === view.you ? swapped(shown, view) : shown.hand };
    case 'lost': {
      const { of, who, why } = what;
      const was = shown.cards[of] ?? [];
      const at = was.findIndex((card, i) => card === null && view.cards[of]?.[i] === who);
      return {
        ...shown,
        cards: { ...shown.cards, [of]: was.map((card, i) => (i === at ? who : card)) },
        hand:
          of === view.you
            ? (shown.hand?.map((c, i) => (i === at ? { who, lost: true } : c)) ?? null)
            : shown.hand,
        claims: why === 'bluff' || why === 'challenge' ? shown.claims : [],
      };
    }
    case 'out':
      return { ...shown, cells: { ...shown.cells, [what.who]: 0 } };
    case 'dealt':
    case 'challenge':
    case 'won':
      return shown;
  }
}

/** What happened between two views of a game; `null` when it can't be told. */
function between(before: MutinyView, after: MutinyView): Happening[] | null {
  const news = after.happened.length - before.happened.length;
  return news < 0 || news > MOST ? null : after.happened.slice(before.happened.length);
}

/** How long everything between two views takes, in ms. */
export const playTime = (before: MutinyView, after: MutinyView): number =>
  lengthOfAll(between(before, after) ?? []);

/** Once everything was shown, the table is as the view says; holograms stay while they matter. */
const settled = (view: MutinyView, { claims }: Shown): Shown => ({
  ...shownFrom(view),
  claims: view.play === null ? [] : claims,
});

export function receive(staging: Staging, view: MutinyView): Staging {
  const { latest, shown, steps, asked } = staging;
  if (latest === view) return staging;
  const news = latest === null ? null : between(latest, view);
  if (latest === null || news === null)
    return { latest: view, shown: shownFrom(view), steps: [], asked: view.asked };
  if (news.length === 0) {
    const last = steps.at(-1);
    return last === undefined
      ? { latest: view, shown: settled(view, shown), steps, asked: view.asked }
      : {
          latest: view,
          asked,
          shown,
          steps: [...steps.slice(0, -1), { ...last, after: settled(view, last.after) }],
        };
  }
  const more: Step[] = [];
  let now = steps.at(-1)?.after ?? shown;
  for (const [i, what] of news.entries()) {
    now = roll(now, what, view);
    if (i === news.length - 1) now = settled(view, now);
    more.push({ id: latest.happened.length + i, what, after: now });
  }
  return { latest: view, shown, steps: [...steps, ...more], asked };
}

/** Part of what the first step changes is on the table already. */
export function land(staging: Staging, id: number, part: keyof Shown): Staging {
  const [now] = staging.steps;
  if (now?.id !== id) return staging;
  return { ...staging, shown: { ...staging.shown, [part]: now.after[part] } };
}

/** The first step was played. */
export function finish(staging: Staging, id: number): Staging {
  const [now, ...rest] = staging.steps;
  if (now?.id !== id) return staging;
  const asked = rest.length === 0 ? (staging.latest?.asked ?? -1) : staging.asked;
  return { ...staging, shown: now.after, steps: rest, asked };
}

/**
 * Whether what `view` asks can be answered now. It stays so while others answer
 * the same question, also as what they do is shown.
 */
export const isOpen = ({ asked }: Staging, view: MutinyView) => asked === view.asked;
