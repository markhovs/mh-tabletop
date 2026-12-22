import { describe, expect, it } from 'vitest';

import { cards } from '../content/cards';
import { characters } from '../content/characters';
import { events } from '../content/events';
import { roles } from '../content/roles';
import {
  back,
  cardArt,
  characterArt,
  eventArt,
  findPicture,
  roleArt,
  room,
} from './index';

const drawings = import.meta.glob<string>('./**/*.svg', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const files = Object.keys(import.meta.glob('./**/*.{svg,png,webp,avif}'));

describe('the pictures', () => {
  it('are there for every card, character, role and event', () => {
    expect(Object.keys(cardArt)).toEqual(Object.keys(cards));
    expect(Object.keys(characterArt)).toEqual(Object.keys(characters));
    expect(Object.keys(roleArt)).toEqual(Object.keys(roles));
    expect(Object.keys(eventArt)).toEqual(Object.keys(events));
    const all = [cardArt, characterArt, roleArt, eventArt, room].flatMap((art) =>
      Object.values(art),
    );
    // Cards and characters of the base game, then of Cowtown; roles, events, rooms and the back.
    expect(new Set([...all, back]).size).toBe(22 + 22 + 16 + 18 + 4 + 30 + 2 + 1);
  });

  it('are all used', () => {
    const wanted = [
      ...Object.keys(cards).map((id) => `./cards/${id}`),
      ...Object.keys(characters).map((id) => `./characters/${id}`),
      ...Object.keys(roles).map((id) => `./roles/${id}`),
      ...Object.keys(events).map((id) => `./events/${id}`),
      './back',
      './room/wide',
      './room/tall',
    ];
    expect(files.map((file) => file.replace(/\.\w+$/, '')).sort()).toEqual(wanted.sort());
  });

  it('say which one is missing, or there twice', () => {
    const some = { './cards/shot.svg': 'a', './cards/shot.png': 'b' };
    expect(() => findPicture(some, 'cards/shot')).toThrow(/two pictures.*cards\/shot/);
    expect(() => findPicture(some, 'cards/beer')).toThrow(/no picture.*cards\/beer/);
  });
});

describe.each(Object.entries(drawings))('%s', (file, svg) => {
  it('is drawn to size', () => {
    const size = file === './back.svg' ? '0 0 100 140' : '0 0 240 200';
    expect(/viewBox="([^"]*)"/.exec(svg)?.[1]).toBe(size);
  });

  it('is only a drawing: no code, no text, nothing from elsewhere', () => {
    expect(svg).not.toMatch(/<(script|foreignObject|image|text|style|a)\b/i);
    expect(svg).not.toMatch(/\son\w+=|https?:(?!\/\/www\.w3\.org\/)|url\((?!#)/i);
  });
});
