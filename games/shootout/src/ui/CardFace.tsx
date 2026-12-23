import { cx } from '@mh-tabletop/ui';
import { cardArt } from '../art';
import { cards } from '../content/cards';
import { faceOf, kindOf } from '../deck';
import type { CardId } from '../types';
import s from './card.module.css';
import { Sight, SuitMark } from './Drawn';
import { titleSize } from './fit';
import { useSuit } from './in-force';

/** `hand`: to recognise. `laid`: only its drawing, as small as it gets. */
export type CardSize = 'hand' | 'laid';

const TITLE = { room: 13.4, most: 2.15, stacked: 1.45 };

/** The front of a card, as large as its place. Whoever shows it also says what it is. */
export function CardFace({ card, size = 'hand' }: { card: CardId; size?: CardSize }) {
  const kind = kindOf(card);
  const { name, stays, range, use } = cards[kind];
  const { value, suit: printed } = faceOf(card);
  const { suit, changed } = useSuit(printed);
  return (
    <span
      className={cx(s.card, s[size], stays && (use === undefined ? s.stays : s.later))}
      aria-hidden="true"
    >
      <span className={s.print}>
        <span className={s.title}>
          <span className={s.name} style={{ fontSize: `${titleSize(name, TITLE)}em` }}>
            {name}
          </span>
        </span>
        <span className={s.art}>
          <img src={cardArt[kind]} alt="" draggable={false} />
        </span>
        <span
          className={cx(
            s.corner,
            (suit === '♥' || suit === '♦') && s.red,
            changed && s.changed,
          )}
        >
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
