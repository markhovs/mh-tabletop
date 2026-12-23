import { does, givesIn, plays } from '@mh-tabletop/game-shootout/testing';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { settled } from '../test/crowd';
import { four, play } from '../test/shootout';

const SALOON = 'A round for the house: everyone gains a life.';

describe('reading what was played', () => {
  it('opens the discard pile on its top card, with who played it and what it does', async () => {
    const start = plays(
      four({ ana: { hand: ['saloon'] }, ben: { lives: 2 } }),
      'ana',
      'saloon',
    );
    const { screen, tap, button } = await play(start, 'cy');
    await tap(button('Read what was played'));
    const sheet = screen.getByRole('dialog', { name: 'Last played' });
    const [top] = sheet.getByRole('listitem').elements();
    expect(top?.textContent).toContain('Ana plays Saloon');
    expect(top?.textContent).toContain(SALOON);
  });

  it('also tells what is being answered, once answers lie on top of it', async () => {
    const start = does(
      plays(
        four({ ana: { hand: ['ambush'] }, ben: { hand: ['shot'] } }),
        'ana',
        'ambush',
      ),
      'ben',
      { type: 'answer', card: 'shot-0' },
    );
    const { screen, tap, button } = await play(start, 'cy');
    await tap(button('Read what was played'));
    const sheet = screen.getByRole('dialog', { name: 'Last played' });
    const items = sheet
      .getByRole('listitem')
      .elements()
      .map((el) => el.textContent);
    expect(items).toHaveLength(2);
    expect(items[0]).toContain('Ben answers with Shot');
    expect(items[1]).toContain('Ana plays Ambush');
  });

  it('keeps to the last few', async () => {
    let s = four({
      ana: {
        hand: ['stagecoach', 'barrel', 'scope', 'mustang', 'range2', 'jail', 'shot'],
      },
      ben: { hand: [] },
    });
    for (const card of ['stagecoach', 'barrel', 'scope', 'mustang', 'range2'] as const) {
      s = plays(s, 'ana', card);
    }
    s = plays(s, 'ana', 'jail', { target: 'ben' });
    s = plays(s, 'ana', 'shot', { target: 'dana' });
    if (s.steps.at(-1)?.t === 'dodge') s = givesIn(s, 'dana');
    const { screen, tap, button } = await play(s, 'cy');
    await tap(button('Read what was played'));
    const items = screen
      .getByRole('dialog', { name: 'Last played' })
      .getByRole('listitem')
      .elements();
    expect(items).toHaveLength(6);
    expect(items[1]?.textContent).toContain('Ana plays Jail on Ben');
  });

  it('has nothing to read while nothing was discarded', async () => {
    const { button } = await play(four({}), 'cy');
    expect(button('Read what was played').query()).toBeNull();
  });

  it.each([
    [390, 664],
    [844, 390],
    [1280, 800],
  ] as const)(
    'says what the top card does under the mouse, within %i×%i',
    async (width, height) => {
      const start = plays(
        four({ ana: { hand: ['saloon'] }, ben: { lives: 2 } }),
        'ana',
        'saloon',
      );
      const { button } = await play(start, 'cy', [width, height]);
      const note = () => document.querySelector('[data-note]');
      // The mouse may still be where another test left it.
      await userEvent.hover(button('Menu'));
      await expect.poll(note).toBeNull();
      await userEvent.hover(button('Read what was played'));
      await expect.poll(() => note()?.textContent).toContain(SALOON);
      await settled();
      const box = note()?.getBoundingClientRect();
      if (box === undefined) throw new Error('it is there');
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      expect(box.bottom).toBeLessThanOrEqual(height);
      // It never covers the card it is about.
      const pile = button('Read what was played').element().getBoundingClientRect();
      expect(
        box.bottom <= pile.top ||
          box.top >= pile.bottom ||
          box.left >= pile.right ||
          box.right <= pile.left,
      ).toBe(true);
      await userEvent.unhover(button('Read what was played'));
      await expect.poll(note).toBeNull();
    },
  );
});
