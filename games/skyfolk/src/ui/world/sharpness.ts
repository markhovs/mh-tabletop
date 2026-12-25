/** How finely a device can draw the island: found out from how long its frames take. */

/** The least fine picture, where full is 1. */
const LEAST = 0.55;
/** Frames within this many ms are on time. */
const ON_TIME = 21;
/** From here on, only a much plainer picture helps. */
const HOPELESS = 120;

export class Sharpness {
  value = 1;
  /** No clouds and no glow. */
  plain = false;
  /** The first frames say nothing. */
  #frames = -90;
  #ms = 0;
  /** How long frames took before anything was done about it. */
  #first = 0;
  /** Less did not help: something else holds the frames back, such as a phone that saves power. */
  #held = false;

  /** A frame took this long. True when the picture has to change. */
  frame(ms: number): boolean {
    this.#frames++;
    // A tab that was away says nothing either.
    if (this.#frames < 0 || ms > 2_000) return false;
    this.#ms += ms;
    if (this.#frames < 90 && this.#ms < 4_000) return false;
    const mean = this.#ms / (this.#frames + 1);
    this.#frames = -1;
    this.#ms = 0;
    if (mean <= ON_TIME || this.plain || !this.#change(mean)) return false;
    this.#frames = -30;
    return true;
  }

  /** Only the air, at this sharpness. */
  simplify(value: number) {
    this.value = value;
    this.plain = true;
  }

  #change(mean: number): boolean {
    if (mean > HOPELESS) {
      this.simplify(0.5);
      return true;
    }
    if (this.#held) {
      if (this.value < 1 || mean < this.#first * 1.2) return false;
      this.value = LEAST;
      return true;
    }
    if (this.value === 1) this.#first = mean;
    if (this.value > LEAST) {
      this.value = Math.max(LEAST, this.value * 0.85);
      return true;
    }
    if (mean < this.#first * 0.9) return false;
    this.#held = true;
    this.value = 1;
    return true;
  }
}
