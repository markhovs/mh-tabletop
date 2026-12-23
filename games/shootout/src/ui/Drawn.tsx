import { cx } from '@mh-tabletop/ui';
import type { Suit } from '../types';

const SUITS: Record<Suit, string> = {
  '♥': 'M12 21.5C5 16 2 11.5 2 7.5c0-3 2.3-5 5-5 2 0 3.8 1 5 3 1.2-2 3-3 5-3 2.7 0 5 2 5 5 0 4-3 8.5-10 14Z',
  '♦': 'M12 1 20.5 12 12 23 3.5 12Z',
  '♠': 'M12 1C9 5.5 2 9.5 2 14.5c0 2.9 2.1 4.7 4.6 4.7 1.6 0 3-.7 4-2-.3 2.3-1.2 4.2-2.6 5.8h8c-1.4-1.6-2.3-3.5-2.6-5.8 1 1.3 2.4 2 4 2 2.5 0 4.6-1.8 4.6-4.7C22 9.5 15 5.5 12 1Z',
  '♣': 'M12 1.5a5 5 0 0 1 4.3 7.5 5 5 0 1 1-2.9 8.3c.3 2.3 1.2 4.1 2.6 5.7H8c1.4-1.6 2.3-3.4 2.6-5.7A5 5 0 1 1 7.7 9 5 5 0 0 1 12 1.5Z',
};

/** A suit, drawn: some phones would show the character as a coloured emoji. */
export function SuitMark({ suit }: { suit: Suit }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d={SUITS[suit]} />
    </svg>
  );
}

/** Lives as cartridges, with only the shade of those that are gone. */
export function Bullets({
  lives,
  of,
  className,
  gone,
}: {
  lives: number;
  of: number;
  className: string | undefined;
  /** What those that are gone look like. */
  gone: string | undefined;
}) {
  return Array.from({ length: of }, (_, i) => (
    <svg
      // biome-ignore lint/suspicious/noArrayIndexKey: lives are alike, and only their number changes
      key={i}
      viewBox="0 0 10 24"
      className={cx(className, i >= lives && gone)}
      data-life={i < lives ? 'left' : 'gone'}
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M1.5 9C1.5 4 3.5 1 5 0c1.5 1 3.5 4 3.5 9ZM1 10.5h8V21H1ZM.5 22h9v2h-9Z"
      />
    </svg>
  ));
}

const points = (inner: number, outer: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const radius = i % 2 === 0 ? outer : inner;
    return `${(Math.cos(angle) * radius).toFixed(1)},${(Math.sin(angle) * radius).toFixed(1)}`;
  }).join(' ');
const STAR = points(6, 12.5);
const STAR_INSIDE = points(3, 6);

/** The sheriff's star. */
export function Star() {
  return (
    <svg viewBox="-14 -14 28 28" aria-hidden="true">
      <polygon
        points={STAR}
        fill="#e2a94f"
        stroke="#21160f"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon points={STAR_INSIDE} fill="none" stroke="#21160f" strokeWidth="1.2" />
    </svg>
  );
}

/** A sight, to put a weapon's reach in. */
export function Sight() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle
        cx="20"
        cy="20"
        r="14"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
      />
      <path
        d="M20 0v10M20 30v10M0 20h10M30 20h10"
        stroke="currentColor"
        strokeWidth="3.5"
      />
    </svg>
  );
}

/** An hourglass, on a card that can't be used before its player's next turn. */
export function Hourglass() {
  return (
    <svg viewBox="0 0 24 32" aria-hidden="true">
      <path
        d="M4 2h16M4 30h16M6 2c0 9 12 9 12 14s-12 5-12 14M18 2c0 9-12 9-12 14s12 5 12 14"
        fill="#f4e3ba"
        stroke="#21160f"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M9 26c1-3 5-3 6 0z" fill="#d8912b" />
    </svg>
  );
}
