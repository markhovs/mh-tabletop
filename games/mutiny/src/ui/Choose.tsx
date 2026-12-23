import type { StageSize } from '@mh-tabletop/ui';
import { type CSSProperties, useEffect, useRef, useState } from 'react';

import { crew } from '../content/crew';
import type { Character } from '../types';
import { CrewCard } from './CrewCard';
import s from './choose.module.css';
import { cx } from './cx';
import { Press } from './Press';
import { hear } from './sound/play';

/** Narrower than this, what a card says about someone is too small to read. */
const READABLE = 130;

/** How wide cards can be for `count` of them to fit, in two rows on an upright phone. */
function cardWidth(count: number, { width, height }: StageSize) {
  const rows = width < 640 ? Math.ceil(count / 2) : 1;
  const across = (width - (rows > 1 ? 48 : 80)) / Math.ceil(count / rows);
  const down = ((height - (height < 480 ? 180 : 210)) * 0.75) / rows;
  return Math.floor(Math.min(190, across, Math.max(down, 90)));
}

/** Cards to choose from, in front of everything else: as many as you are to have. */
export function Choose({
  title,
  note,
  cards,
  keep,
  button,
  stage,
  busy,
  onChoose,
}: {
  title: string;
  note: string;
  cards: readonly Character[];
  keep: number;
  button: string;
  stage: StageSize;
  busy: boolean;
  onChoose(chosen: number[]): void;
}) {
  const [chosen, setChosen] = useState<readonly number[]>([]);
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => {
    // The keyboard comes along, unless it is being written with.
    if (!(document.activeElement instanceof HTMLInputElement)) sheet.current?.focus();
  }, []);
  const size = cardWidth(cards.length, stage);
  const columns = stage.width < 640 ? Math.min(2, cards.length) : cards.length;
  const toggle = (i: number) => {
    hear('card');
    setChosen((now) =>
      now.includes(i) ? now.filter((other) => other !== i) : [...now, i].slice(-keep),
    );
  };
  return (
    <section
      ref={sheet}
      aria-label={title}
      tabIndex={-1}
      data-place="choose"
      className={s.sheet}
    >
      <h2>{title}</h2>
      <p>{note}</p>
      <div
        className={cx(s.cards, chosen.length > 0 && s.some)}
        style={{ '--w': `${size}px`, '--columns': columns } as CSSProperties}
      >
        {cards.map((who, i) => (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: two may be alike
            key={i}
            type="button"
            className={cx(
              s.card,
              cards.length % 2 === 1 && i === cards.length - 1 && s.alone,
            )}
            aria-pressed={chosen.includes(i)}
            aria-label={crew[who].name}
            onClick={() => toggle(i)}
          >
            <CrewCard who={who} full={size >= READABLE} />
          </button>
        ))}
      </div>
      <Press
        disabled={busy || chosen.length !== keep}
        onClick={() => onChoose([...chosen].sort((a, b) => a - b))}
      >
        {button}
      </Press>
    </section>
  );
}
