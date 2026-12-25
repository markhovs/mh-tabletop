import { goodsText } from '../content/words';
import { asCards } from '../goods';
import type { Good, Goods, Trade } from '../types';
import { goodArt } from './art';
import s from './goods.module.css';

export const GoodPicture = ({ good, className }: { good: Good; className?: string }) => (
  <img src={goodArt(good)} alt="" className={className ?? s.good} />
);

/** So many of each good, as numbers with pictures. */
export const GoodsRow = ({ goods, giving }: { goods: Goods; giving?: boolean }) => (
  <span className={giving ? s.give : s.get}>
    <span className="sr-only">{goodsText(goods)}</span>
    {goods.map((n, good) =>
      n === 0 ? null : (
        // biome-ignore lint/suspicious/noArrayIndexKey: a good is its place
        <span key={good} aria-hidden="true">
          {n}
          <GoodPicture good={good as Good} />
        </span>
      ),
    )}
  </span>
);

/** A price, a picture for each; grey where `lacks` says you don't have it. */
export function Price({ cost, lacks }: { cost: Goods; lacks: Trade }) {
  const left = cost.map((n, good) => n - (lacks[good] ?? 0));
  return (
    <span className={s.price}>
      {asCards(cost).map((good, i) => {
        left[good] = (left[good] ?? 0) - 1;
        return (
          <img
            // biome-ignore lint/suspicious/noArrayIndexKey: a price never changes
            key={i}
            src={goodArt(good)}
            alt=""
            className={(left[good] ?? 0) < 0 ? s.lacking : s.good}
          />
        );
      })}
    </span>
  );
}
