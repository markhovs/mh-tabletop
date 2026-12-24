import { RATES } from './content';
import type { Good, Goods, Trade } from './types';

export const ALL_GOODS: readonly Good[] = [0, 1, 2, 3, 4];

export const none = (): Goods => [0, 0, 0, 0, 0];
export const only = (good: Good, count = 1): Goods => {
  const goods = none();
  goods[good] = count;
  return goods;
};
export const total = (goods: Goods): number => goods.reduce((sum, n) => sum + n, 0);
const both = (a: Goods, b: Goods, how: (x: number, y: number) => number): Goods => {
  const out = none();
  for (const good of ALL_GOODS) out[good] = how(a[good], b[good]);
  return out;
};
export const plus = (a: Goods, b: Goods): Goods => both(a, b, (x, y) => x + y);
export const minus = (a: Goods, b: Goods): Goods => both(a, b, (x, y) => x - y);
export const has = (held: Goods, asked: Goods): boolean =>
  ALL_GOODS.every((good) => held[good] >= asked[good]);
/** One card for each, in the order of the goods. */
export const asCards = (goods: Goods): Good[] =>
  ALL_GOODS.flatMap((good) =>
    Array.from({ length: Math.max(0, goods[good]) }, () => good),
  );

/** What a trade brings, and what it takes. */
export const gains = (trade: Trade): Goods => both(trade, none(), Math.max);
export const gives = (trade: Trade): Goods =>
  both(none(), trade, (zero, n) => Math.max(zero, -n));
/** The same trade as the other side sees it. */
export const reversed = (trade: Trade): Trade => minus(none(), trade);
/** Something for something: nothing is ever given away. */
export const isTrade = (trade: Trade): boolean =>
  trade.some((n) => n > 0) && trade.some((n) => n < 0);
export const sameTrade = (a: Trade, b: Trade): boolean =>
  ALL_GOODS.every((good) => a[good] === b[good]);

/** The supply gives one good for each full `rate` of another. */
export function fitsRates(trade: Trade, rates: Goods): boolean {
  const given = gives(trade);
  return (
    isTrade(trade) &&
    ALL_GOODS.every((good) => given[good] % (rates[good] || RATES.supply) === 0) &&
    ALL_GOODS.reduce<number>((sum, good) => sum + given[good] / rates[good], 0) ===
      total(gains(trade))
  );
}
