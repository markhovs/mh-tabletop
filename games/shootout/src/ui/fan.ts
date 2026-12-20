export interface Row {
  count: number;
  /** How wide a card is. */
  width: number;
  /** The room the cards have while they lie still. */
  place: { x: number; width: number };
}

/** How wide the card that is pointed at gets: in px at least, and beside its own width. */
const READABLE = 76;
const POPPED = 1.9;
/** How many cards away the pointer is still felt. */
const REACH = 1.6;
/** Between two cards, when there is room, as a part of their width. */
const GAP = 0.1;

/** Where each card's middle lies: side by side, overlapping once they don't fit. */
export function row({ count, width, place }: Row): number[] {
  const gaps = count - 1;
  const pitch =
    gaps === 0 ? 0 : Math.min(width * (1 + GAP), (place.width - width) / gaps);
  const middle = place.x + place.width / 2;
  return Array.from({ length: count }, (_, i) => middle + (i - gaps / 2) * pitch);
}

/**
 * The same cards while someone looks through them, pointing `at` a place along
 * the row. They spread until none covers another, and swell towards the
 * pointer. Nothing leaves `bounds`.
 */
export function fan({
  at,
  bounds,
  ...cards
}: Row & { at: number; bounds: { left: number; right: number } }): {
  x: number;
  scale: number;
}[] {
  const { count, width } = cards;
  const still = row(cards);
  const left = (still[0] ?? 0) - width / 2;
  const right = (still.at(-1) ?? 0) + width / 2;
  // Every card gets an equal part of the row, however little of it shows.
  const along = Math.min(1, Math.max(0, (at - left) / (right - left)));
  const pointed = Math.min(count - 1, Math.max(0, along * count - 0.5));

  const most = Math.max(READABLE / width, POPPED);
  const scales = still.map((_, i) => {
    const away = Math.min(1, Math.abs(i - pointed) / REACH);
    return 1 + (most - 1) * Math.cos((away * Math.PI) / 2) ** 2;
  });
  // Side by side from the first card on, then moved to where the pointer is.
  const spots: number[] = [];
  for (const [i, scale] of scales.entries()) {
    const half = (width * scale) / 2;
    const before = spots[i - 1];
    const beforeHalf = (width * (scales[i - 1] ?? 0)) / 2;
    spots.push(before === undefined ? half : before + beforeHalf + half);
  }
  const low = Math.floor(pointed);
  const from = spots[low] ?? 0;
  const under = from + ((spots[low + 1] ?? from) - from) * (pointed - low);
  const total = (spots.at(-1) ?? 0) + (width * (scales.at(-1) ?? 1)) / 2;
  const start = Math.max(
    bounds.left,
    Math.min(bounds.right - total, left + along * (right - left) - under),
  );
  return spots.map((x, i) => ({ x: start + x, scale: scales[i] ?? 1 }));
}
