import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BETWEEN, FIRST, Pianist, RETRY } from './pianist';

/** A pianist whose tunes last `length` seconds, and who can only play while `can()`. */
function pianist({
  length = 18,
  can = (): boolean => true,
  random = (): number => 0.5,
} = {}) {
  const played: number[] = [];
  const stopped = vi.fn();
  const player = new Pianist({
    random,
    play: (tune) => {
      if (!can()) return null;
      played.push(tune);
      return { length, stop: stopped };
    },
  });
  return { player, played, stopped };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the saloon’s pianist', () => {
  it('waits a while before the first tune', () => {
    const { player, played } = pianist({ random: () => 0 });
    player.start();
    vi.advanceTimersByTime(FIRST.from - 1);
    expect(played).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(played).toHaveLength(1);
  });

  it('plays now and then: a tune, then a minute or two of quiet', () => {
    const { player, played } = pianist({ random: () => 0 });
    player.start();
    vi.advanceTimersByTime(FIRST.from);
    expect(played).toHaveLength(1);
    // The tune itself, and the quiet after it.
    vi.advanceTimersByTime(18_000 + BETWEEN.from - 1);
    expect(played).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(played).toHaveLength(2);
  });

  it('never plays the same tune twice running', () => {
    let roll = 0;
    const { player, played } = pianist({
      random: () => [0.1, 0.1, 0.1, 0.9][roll++ % 4] ?? 0,
    });
    player.start();
    vi.advanceTimersByTime(FIRST.to + 4 * (18_000 + BETWEEN.to));
    expect(played.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < played.length; i++) expect(played[i]).not.toBe(played[i - 1]);
  });

  it('tries again soon while there is no sound to play into', () => {
    let can = false;
    const { player, played } = pianist({ can: () => can, random: () => 0 });
    player.start();
    vi.advanceTimersByTime(FIRST.from);
    expect(played).toHaveLength(0);
    can = true;
    vi.advanceTimersByTime(RETRY);
    expect(played).toHaveLength(1);
  });

  it('stops at once: the tune now playing fades, and nothing more is played', () => {
    const { player, played, stopped } = pianist({ random: () => 0 });
    player.start();
    vi.advanceTimersByTime(FIRST.from);
    player.stop();
    expect(stopped).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(10 * 60_000);
    expect(played).toHaveLength(1);
  });
});
