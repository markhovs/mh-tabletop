/** How wide the title font's letters are, in hundredths of its size. */
const WIDTHS: readonly (readonly [number, string])[] = [
  [33, "' -’"],
  [51, '!1iI'],
  [68, 'lz7fsLeFZ'],
  [76, 'j2S5EJctg3T8'],
  [85, 'CGp69abr4oq'],
  [92, 'Pdk0RAnuBvD'],
  [98, 'yOQxUKVN'],
  [114, 'XYhmHM'],
  [151, 'wW'],
];

const letterWidth = (letter: string) =>
  (WIDTHS.find(([, letters]) => letters.includes(letter))?.[0] ?? 98) / 100;

/** How wide a text is in the title font, in its own size. */
const widthOf = (text: string) =>
  [...text].reduce((sum, letter) => sum + letterWidth(letter), 0);

/** The narrowest a text can be on two lines. */
function onTwoLines(text: string): number {
  const words = text.split(' ');
  const splits = words
    .slice(1)
    .map((_, i) =>
      Math.max(
        widthOf(words.slice(0, i + 1).join(' ')),
        widthOf(words.slice(i + 1).join(' ')),
      ),
    );
  return Math.min(widthOf(text), ...splits);
}

/**
 * How large a title can be to fit into `room`, and at most `most`. With
 * `stacked`, it may also go on two lines, at most that large.
 */
export function titleSize(
  text: string,
  { room, most, stacked = 0 }: { room: number; most: number; stacked?: number },
): number {
  const size = Math.max(
    Math.min(most, room / widthOf(text)),
    Math.min(stacked, room / onTwoLines(text)),
  );
  return Math.floor(size * 100) / 100;
}
