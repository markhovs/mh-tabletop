import { cx } from '@mh-tabletop/ui';
import { back } from '../art';
import { cards } from '../content/cards';
import { hints } from '../content/signs';
import { words } from '../content/table';
import { kindOf } from '../deck';
import { CardFace } from './CardFace';
import { type Box, CARD_RATIO, shelve } from './layout';
import type { Take } from './play';
import s from './shelf.module.css';

/** Cards to choose from, side by side over the table. */
export function Shelf({
  offered,
  chosen,
  box,
  largest,
  disabled,
  onTap,
}: {
  offered: readonly Take[];
  chosen: Take | null;
  /** Where on the stage there is room for it. */
  box: Box;
  /** How wide a card is at most. */
  largest: number;
  disabled: boolean;
  onTap(take: Take): void;
}) {
  const { columns, width } = shelve(offered.length, box, largest);
  return (
    <section
      aria-label={words.onOffer}
      data-spot="shelf"
      className={s.place}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
    >
      <ul
        className={s.shelf}
        style={{ gridTemplateColumns: `repeat(${columns}, ${width}px)` }}
      >
        {offered.map((take, i) => (
          <li key={take} style={{ animationDelay: `${i * 60}ms` }}>
            <button
              type="button"
              aria-label={take === 'hand' ? hints.fromHand : cards[kindOf(take)].name}
              aria-pressed={chosen === take}
              disabled={disabled}
              className={cx(s.card, chosen === take && s.chosen)}
              style={{ width, height: width * CARD_RATIO }}
              onClick={() => onTap(take)}
            >
              {take === 'hand' ? (
                <img src={back} alt="" draggable={false} className={s.back} />
              ) : (
                <CardFace card={take} />
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
