import { z } from 'zod';

/**
 * How many of each part an owl is put together from. There are more colours
 * than seats at any table, so everyone at one can have a colour of their own.
 */
export const OWL_PARTS = { colour: 10, tufts: 4, eyes: 4, extra: 6 } as const;

const zPart = (count: number) =>
  z
    .number()
    .int()
    .min(0)
    .max(count - 1);

/** Which of each part someone's owl has. */
export const zOwl = z.strictObject({
  colour: zPart(OWL_PARTS.colour),
  tufts: zPart(OWL_PARTS.tufts),
  eyes: zPart(OWL_PARTS.eyes),
  extra: zPart(OWL_PARTS.extra),
});
export type Owl = z.infer<typeof zOwl>;

/** The owl of a seat whose player never chose one: always the same for the same seat. */
export function owlFor(id: string): Owl {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let left = hash >>> 0;
  const part = (count: number) => {
    const value = left % count;
    left = Math.floor(left / count);
    return value;
  };
  return {
    colour: part(OWL_PARTS.colour),
    tufts: part(OWL_PARTS.tufts),
    eyes: part(OWL_PARTS.eyes),
    extra: part(OWL_PARTS.extra),
  };
}

/**
 * `owl`, in the nearest colour none of `taken` has, so nobody at a table
 * shares a colour. Should every colour be taken, it stays as it is.
 */
export function freeOwl(owl: Owl, taken: readonly Owl[]): Owl {
  const used = new Set(taken.map(({ colour }) => colour));
  const count = OWL_PARTS.colour;
  for (let step = 0; step < count; step++) {
    // Down first, then up: the nearest either way.
    for (const colour of step === 0
      ? [owl.colour]
      : [owl.colour - step, owl.colour + step]) {
      const wrapped = ((colour % count) + count) % count;
      if (!used.has(wrapped)) return { ...owl, colour: wrapped };
    }
  }
  return owl;
}

/** Any owl there is, in a colour none of `taken` has. */
export function randomOwl(random: () => number, taken: readonly Owl[] = []): Owl {
  const pick = (count: number) => Math.min(count - 1, Math.floor(random() * count));
  return freeOwl(
    {
      colour: pick(OWL_PARTS.colour),
      tufts: pick(OWL_PARTS.tufts),
      eyes: pick(OWL_PARTS.eyes),
      extra: pick(OWL_PARTS.extra),
    },
    taken,
  );
}
