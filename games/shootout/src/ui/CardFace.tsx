import { cardArt } from '../art';
import { cards } from '../content/cards';
import { faceOf, kindOf } from '../deck';
import type { CardId } from '../types';
import s from './card.module.css';
import { cx } from './cx';
import { Sight, SuitMark } from './Drawn';
import { titleSize } from './fit';

/** `hand`: to recognise. `large`: to read. `laid`: only its drawing, as small as it gets. */
export type CardSize = 'hand' | 'large' | 'laid';

const TITLE = {
  hand: { room: 13.4, most: 2.15, stacked: 1.45 },
  laid: { room: 13.4, most: 2.15, stacked: 1.45 },
  large: { room: 12.8, most: 1.75 },
} as const;

/** The front of a card, as large as its place. Whoever shows it also says what it is. */
export function CardFace({ card, size = 'hand' }: { card: CardId; size?: CardSize }) {
  const kind = kindOf(card);
  const { name, text, stays, range } = cards[kind];
  const { value, suit } = faceOf(card);
  return (
    <span className={cx(s.card, s[size], stays && s.stays)} aria-hidden="true">
      <span className={s.print}>
        <span className={s.title}>
          <span
            className={s.name}
            style={{ fontSize: `${titleSize(name, TITLE[size])}em` }}
          >
            {name}
          </span>
        </span>
        <span className={s.art}>
          <img src={cardArt[kind]} alt="" draggable={false} />
        </span>
        {size === 'large' ? <span className={s.text}>{text}</span> : null}
        <span className={cx(s.corner, (suit === '♥' || suit === '♦') && s.red)}>
          {value}
          <SuitMark suit={suit} />
        </span>
        {range === undefined ? null : (
          <span className={s.range}>
            <Sight />
            <b>{range}</b>
          </span>
        )}
      </span>
    </span>
  );
}
