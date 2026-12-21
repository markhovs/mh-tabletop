import { TUNES } from './music';

/** Before the first tune, in ms: the table settles first. */
export const FIRST = { from: 8_000, to: 20_000 };
/** Between the end of one tune and the next, in ms: the piano is there now and then, not always. */
export const BETWEEN = { from: 60_000, to: 120_000 };
/** While there is no sound to play into, how soon to look again, in ms. */
export const RETRY = 5_000;

/** A tune that has begun: how long it lasts, in seconds, and a way to end it early. */
export interface Playing {
  length: number;
  stop(): void;
}

/**
 * Decides when the piano plays, and which tune: never the same one twice
 * running. `play` starts a tune, or answers `null` when there is no sound to
 * play into (no tap yet, music off, muted, or the tab hidden).
 */
export class Pianist {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private playing: Playing | null = null;
  private last: number | null = null;

  constructor(
    private readonly deps: {
      random(): number;
      play(tune: number): Playing | null;
    },
  ) {}

  start(): void {
    this.after(this.within(FIRST));
  }

  stop(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.playing?.stop();
    this.playing = null;
  }

  private within({ from, to }: { from: number; to: number }) {
    return from + this.deps.random() * (to - from);
  }

  private after(ms: number) {
    this.timer = setTimeout(() => this.next(), ms);
  }

  private next() {
    const count = TUNES.length;
    const roll = Math.floor(
      this.deps.random() * (this.last === null ? count : count - 1),
    );
    const tune = this.last !== null && roll >= this.last ? roll + 1 : roll;
    const playing = this.deps.play(tune);
    if (playing === null) {
      this.after(RETRY);
      return;
    }
    this.last = tune;
    this.playing = playing;
    this.after(playing.length * 1000 + this.within(BETWEEN));
  }
}
