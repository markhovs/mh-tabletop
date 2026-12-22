/** What is played on the table, and which view of the game everyone sees meanwhile. */
import type { Chamber, Counts, Opening, TempleView } from '../types';

export type Act =
  | { do: 'open'; opening: Opening; tense: boolean }
  | { do: 'round-over'; round: number }
  | { do: 'deal' };

export interface Step {
  /** Tells it apart from every other step at this table. */
  id: string;
  act: Act;
  /** How the table looks for as long as it plays. */
  shown: TempleView;
}

export interface Staging {
  /** The newest view that was received. */
  latest: TempleView | null;
  /** What is still to be played, the one that plays now first. */
  steps: readonly Step[];
}

export const idle: Staging = { latest: null, steps: [] };

/** The moments of an opening, in ms, one after the other. */
export const OPENING = {
  /** The key flies to the door. */
  fly: 480,
  /** It turns in the lock. */
  turn: 220,
  /** Everyone holds their breath: longer where it could end the game. */
  wait: 280,
  tenseWait: 1500,
  /** The slab goes up, until what is behind it can be seen. */
  slab: 520,
  /** What was found stays in sight. */
  empty: 650,
  find: 1150,
  /** The door goes back to where it stands. */
  back: 420,
} as const;

/** The end of a round, in ms: a word about it, the torch going out, the doors leaving. */
export const ROUND_OVER = { word: 700, torch: 1100, clear: 620 } as const;

/** The end of the game, in ms: the hall changes, then each character turns around. */
export const ENDING = { before: 900, each: 170, turn: 480, look: 1800 } as const;

type Progress = Pick<TempleView, 'found' | 'total'>;

/** Whether the next chamber could end the game, as everyone can see. */
export const isTense = ({ found, total }: Progress) =>
  found.fire === total.fire - 1 || found.gold === total.gold - 1;

const waitOf = (tense: boolean) => (tense ? OPENING.tenseWait : OPENING.wait);
/** From the start of an opening until its slab moves. */
export const slabAt = (tense: boolean) => OPENING.fly + OPENING.turn + waitOf(tense);
const lookOf = (found: Chamber) => (found === 'empty' ? OPENING.empty : OPENING.find);

/** How long an opening takes, in ms. */
export const openingTime = (before: Progress, found: Chamber) =>
  slabAt(isTense(before)) + OPENING.slab + lookOf(found) + OPENING.back;

export const roundOverTime = ROUND_OVER.word + ROUND_OVER.torch + ROUND_OVER.clear;

const less = (counts: Counts, one: Chamber): Counts => ({
  ...counts,
  [one]: counts[one] - 1,
});

/** How long the hall tells how it ended, in ms. */
export const endingTime = ({ doors }: Pick<TempleView, 'doors'>) =>
  ENDING.before + Object.keys(doors).length * ENDING.each + ENDING.turn + ENDING.look;

/** How long after one door the next is dealt, in ms. */
export const NEXT_DOOR = 24;
/** How long it takes to deal so many doors, in ms. */
export const dealTime = (doors: number) => Math.max(900, doors * NEXT_DOOR + 480);

/** The table right after an opening, before anything is cleared away for the next round. */
function revealed(view: TempleView, opening: Opening): TempleView {
  const { of, door, found } = opening;
  return {
    ...view,
    doors: {
      ...view.doors,
      [of]: (view.doors[of] ?? []).map((was, i) => (i === door ? found : was)),
    },
    holds: view.holds !== null && of === view.you ? less(view.holds, found) : view.holds,
    found: { ...view.found, [found]: view.found[found] + 1 },
    key: of,
    left: view.left - 1,
    opened: [...view.opened, opening],
  };
}

/** What there is to play between two views that are one opening apart. */
function between(before: TempleView, after: TempleView, opening: Opening): Step[] {
  const id = `${after.opened.length}`;
  const steps: Step[] = [
    {
      id: `open-${id}`,
      act: { do: 'open', opening, tense: isTense(before) },
      shown: before,
    },
  ];
  if (isRoundOver(before, after)) {
    steps.push({
      id: `round-over-${id}`,
      act: { do: 'round-over', round: before.round },
      shown: revealed(before, opening),
    });
  }
  if (after.round > before.round) {
    steps.push({ id: `deal-${id}`, act: { do: 'deal' }, shown: after });
  }
  return steps;
}

/** How many openings `view` is ahead of what was received. */
const ahead = (latest: TempleView, view: TempleView) =>
  view.opened.length - latest.opened.length;

/** Whether nothing of this game has happened yet. */
const isFresh = (view: TempleView) =>
  view.round === 1 && view.phase === 'looking' && view.opened.length === 0;

const isRoundOver = (before: TempleView, after: TempleView) =>
  after.round > before.round || after.over?.why === 'time';

/** How long everything between two views takes, in ms. */
export function playTime(before: TempleView, after: TempleView): number {
  const opening = after.opened.at(-1);
  if (ahead(before, after) !== 1 || opening === undefined) return 0;
  return (
    openingTime(before, opening.found) +
    (isRoundOver(before, after) ? roundOverTime : 0) +
    (after.round > before.round ? dealTime(Object.values(after.doors).flat().length) : 0)
  );
}

export function receive(staging: Staging, view: TempleView): Staging {
  const { latest, steps } = staging;
  if (latest === view) return staging;
  if (latest === null || ahead(latest, view) < 0) {
    return {
      latest: view,
      steps: isFresh(view) ? [{ id: 'deal-0', act: { do: 'deal' }, shown: view }] : [],
    };
  }
  const opening = view.opened.at(-1);
  if (ahead(latest, view) === 1 && opening !== undefined) {
    return { latest: view, steps: [...steps, ...between(latest, view, opening)] };
  }
  // Whoever was away sees how things are, not everything they missed.
  if (ahead(latest, view) > 1) return { latest: view, steps: [] };
  return {
    latest: view,
    steps: steps.map((step) =>
      step.act.do === 'deal' && step.shown === latest ? { ...step, shown: view } : step,
    ),
  };
}

/** The first step was played. */
export const advance = ({ latest, steps }: Staging): Staging => ({
  latest,
  steps: steps.slice(1),
});

/** How the table looks now. `view` may be newer than what was received. */
export function seen({ latest, steps }: Staging, view: TempleView): TempleView {
  const [now] = steps;
  if (latest === null || ahead(latest, view) < 0 || ahead(latest, view) > 1) return view;
  if (now !== undefined) return now.shown;
  return ahead(latest, view) === 1 ? latest : view;
}

/** Whether everything there is to know from `view` is on the table. */
export const isStill = ({ latest, steps }: Staging, view: TempleView) =>
  steps.length === 0 && latest !== null && ahead(latest, view) === 0;
