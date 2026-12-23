import { FACES } from '../content/setup';
import type { Role } from '../types';

const files = import.meta.glob<string>('./**/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

function picture(name: string): string {
  const url = files[`./${name}.webp`];
  if (url === undefined) throw new Error(`no picture for art/${name}`);
  return url;
}

const portraitsOf = (role: Role) =>
  Array.from({ length: FACES[role] }, (_, i) => picture(`characters/${role}-${i}`));

/** Everyone who can be dealt, by role. */
export const portraits: Record<Role, readonly string[]> = {
  adventurer: portraitsOf('adventurer'),
  guardian: portraitsOf('guardian'),
};

export const portraitOf = (role: Role, face: number) =>
  portraits[role][face] ?? picture(`characters/${role}-0`);

/** A chamber's frame, the slab that closes it, and what can be behind that. */
export const doorArt = {
  frame: picture('door/frame'),
  slab: picture('door/slab'),
  gold: picture('door/gold'),
  fire: picture('door/fire'),
  empty: picture('door/empty'),
};

/** The hall, for wide screens, upright tablets and phones. */
export const hall = {
  wide: picture('hall/wide'),
  tablet: picture('hall/tablet'),
  tall: picture('hall/tall'),
};

export const keyArt = picture('key');
/** The stone a name is carved in, and the one with the score. */
export const nameArt = picture('name');
export const scoreArt = picture('score');
