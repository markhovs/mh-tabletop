import type { Character } from '../types';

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

const everyone = (folder: string): Readonly<Record<Character, string>> => ({
  quartermaster: picture(`${folder}/quartermaster`),
  saboteur: picture(`${folder}/saboteur`),
  smuggler: picture(`${folder}/smuggler`),
  envoy: picture(`${folder}/envoy`),
  engineer: picture(`${folder}/engineer`),
});

/** Everyone as they are on their card, and as the hologram that claims to be them. */
export const portraits = everyone('crew');
export const holograms = everyone('hologram');

/** The bridge, for wide screens, upright tablets and phones; its window is a hole. */
export const rooms = {
  wide: picture('room/wide'),
  square: picture('room/square'),
  tall: picture('room/tall'),
};

/** The airlock: two leaves that slide behind a ring. */
export const hatch = {
  left: picture('hatch/left'),
  right: picture('hatch/right'),
  ring: picture('hatch/ring'),
};

export const cellArt = picture('cell');
export const podArt = picture('pod');
