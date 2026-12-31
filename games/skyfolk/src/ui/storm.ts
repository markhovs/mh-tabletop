/** The storm as everyone sees it: when it is awake, and the gust that carries off a good. */
import type { SkyfolkView } from '../types';
import type { Shown, Step } from './staging';

export type Point = readonly [x: number, y: number];

/** The storm is there, and lightning strikes, after this part of its flight. */
export const HITS = 0.82;
/** When the gust tears a good out of a hand, and when it lands, as parts of the whole. */
export const GUST = { tears: 0.24, lands: 0.86 };

/** Whether these dice wake the storm. */
export const wakes = (dice: Shown['dice']): boolean =>
  dice !== null && dice[0] + dice[1] === 7;

/** Whether the sky is dark: from when the storm wakes until it has what it came for. */
export function isStormy(step: Step | null, view: SkyfolkView): boolean {
  // Some maps have none.
  if (view.storm < 0) return false;
  if (step === null) return ['discard', 'storm', 'steal'].includes(view.step.kind);
  const { what } = step;
  // The card may win the storm circle first.
  const card = what.type === 'circle' ? step.prior : what;
  if (card?.type === 'played') return card.card === 'stormcaller';
  return ['returned', 'storm', 'raider', 'stolen'].includes(what.type);
}

/** Whether someone has too many goods now, once the table sees the 7. */
export const givesBack = (
  { dice, turn }: Pick<Shown, 'dice' | 'turn'>,
  { step, turn: newest }: Pick<SkyfolkView, 'step' | 'turn'>,
  id: string,
): boolean =>
  wakes(dice) &&
  turn === newest &&
  step.kind === 'discard' &&
  step.owes[id] !== undefined;

const between = (a: Point, b: Point, k: number): Point => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
];
const bend = (a: Point, over: Point, b: Point, k: number): Point =>
  between(between(a, over, k), between(over, b, k), k);
const soft = (k: number) => k * k * (3 - 2 * k);

/** The way of a gust, from 0 to 1: out of the storm to a hand, and over the island to another. */
export function gustWay(
  storm: Point,
  from: Point,
  to: Point,
  { width, height }: { width: number; height: number },
): (k: number) => Point {
  const { tears, lands } = GUST;
  const down: Point = [
    from[0] + (storm[0] - from[0]) * 0.35,
    Math.min(storm[1], from[1]) - 30,
  ];
  // Between two banners it goes low, and with a hand below, high.
  const high = Math.max(from[1], to[1]) > height / 2;
  const over: Point = [
    width * (width < height ? 0.62 : 0.56),
    height * (high ? 0.34 : 0.66),
  ];
  return (k) =>
    k < tears
      ? bend(storm, down, from, soft(Math.max(0, k) / tears))
      : bend(from, over, to, soft(Math.min(1, (k - tears) / (lands - tears))));
}
