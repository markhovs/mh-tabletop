import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-react';

import { cards } from '../content/cards';
import { characters } from '../content/characters';
import { events } from '../content/events';
import { chapters } from '../content/how-to-play';
import type { SetId } from '../types';
import { Rules } from './Rules';

afterEach(cleanup);

/** The names listed in a chapter, of its cards and of its characters. */
function listed(chapter: Element) {
  return [...chapter.querySelectorAll('li b')].map((b) =>
    b.textContent?.replace(/\.$/, ''),
  );
}

const named = <T extends { name: string; set: SetId }>(
  all: Record<string, T>,
  set: SetId,
) =>
  Object.values(all)
    .filter((it) => it.set === set)
    .map(({ name }) => name);

const chapter = (title: string) => {
  const found = document.querySelector(`[data-chapter="${title}"]`);
  if (found === null) throw new Error(`no chapter ${title}`);
  return found;
};

describe('the rules', () => {
  it('teach the base game first, with only its own cards and characters', async () => {
    await render(<Rules players={5} options={{}} />);
    const base = chapter(chapters.base.title);
    const names = listed(base);
    for (const name of [...named(cards, 'base'), ...named(characters, 'base')]) {
      expect(names).toContain(name);
    }
    for (const name of [...named(cards, 'cowtown'), ...named(characters, 'cowtown')]) {
      expect(names).not.toContain(name);
    }
  });

  it('give Cowtown a chapter of its own, after the base game, with only what it adds', async () => {
    await render(<Rules players={5} options={{}} />);
    const cowtown = chapter(chapters.cowtown.title);
    expect(
      chapter(chapters.base.title).compareDocumentPosition(cowtown) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const names = listed(cowtown);
    expect(names.toSorted()).toEqual(
      [...named(cards, 'cowtown'), ...named(characters, 'cowtown')].toSorted(),
    );
  });

  it('give events a chapter with every event of both decks', async () => {
    await render(<Rules players={5} options={{}} />);
    expect(listed(chapter(chapters.events.title)).toSorted()).toEqual(
      Object.values(events)
        .map(({ name }) => name)
        .toSorted(),
    );
  });

  it('open the events where the table plays with them', async () => {
    await render(<Rules players={5} options={{ events: 'wild' }} />);
    expect(chapter(chapters.events.title).hasAttribute('open')).toBe(true);
    expect(chapter(chapters.cowtown.title).hasAttribute('open')).toBe(false);
    await cleanup();
    await render(<Rules players={5} options={{ events: 'off' }} />);
    expect(chapter(chapters.events.title).hasAttribute('open')).toBe(false);
  });

  it('say which chapter the table plays, and open it', async () => {
    const screen = await render(<Rules players={5} options={{ cowtown: true }} />);
    const cowtown = chapter(chapters.cowtown.title);
    expect(cowtown.hasAttribute('open')).toBe(true);
    await expect.element(screen.getByText(chapters.played)).toBeVisible();
    await cleanup();
    const without = await render(<Rules players={5} options={{}} />);
    expect(chapter(chapters.cowtown.title).hasAttribute('open')).toBe(false);
    await expect.element(without.getByText(chapters.played)).not.toBeInTheDocument();
  });
});
