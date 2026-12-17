import { describe, expect, it } from 'vitest';

import { mergeHistory } from './history';

const lines = (...ids: string[]) => ids.map((id) => ({ id, text: id }));
const order = (merged: { id: string }[]) => merged.map((entry) => entry.id).join(' ');

describe('mergeHistory', () => {
  it('puts each platform line after the game’s line it followed', () => {
    const anchors = { joined: null, left: 'm2', won: 'm3' };
    expect(
      order(
        mergeHistory(lines('joined', 'left', 'won'), lines('m1', 'm2', 'm3'), anchors),
      ),
    ).toBe('joined m1 m2 left m3 won');
  });

  it('keeps platform lines that came together in their order', () => {
    expect(order(mergeHistory(lines('a', 'b'), lines('m1'), { a: 'm1', b: 'm1' }))).toBe(
      'm1 a b',
    );
  });

  it('puts a line before everything left when the one it followed is gone', () => {
    expect(order(mergeHistory(lines('left'), lines('m8', 'm9'), { left: 'm1' }))).toBe(
      'left m8 m9',
    );
  });

  it('keeps the last game’s lines above a rematch, even when ids start over', () => {
    const anchors = { left: 'm2', won: 'm9', rematch: null };
    expect(
      order(mergeHistory(lines('left', 'won', 'rematch'), lines('m1', 'm2'), anchors)),
    ).toBe('left won rematch m1 m2');
  });
});
