import { does, givesIn, plays } from '@mh-tabletop/game-shootout/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { commands, page } from 'vitest/browser';

import { settled } from '../test/crowd';
import { four, play } from '../test/shootout';

afterEach(async () => {
  await commands.reducedMotion(false);
  await page.viewport(414, 896);
});

const poster = (id: string) => {
  const found = document.querySelector(`[data-poster="${id}"]`);
  if (found === null) throw new Error(`${id} has a poster`);
  return found;
};
/** Whatever is moving on its own right now, as an element. */
const moving = () =>
  document.getAnimations().flatMap((animation) => {
    const { effect } = animation;
    return !(animation instanceof CSSTransition) &&
      effect instanceof KeyframeEffect &&
      effect.target !== null
      ? [effect.target]
      : [];
  });
/** Everything a scene draws over the table. */
const props = () => document.querySelector('[data-scene]')?.children ?? [];

describe('what others do', () => {
  it('flies a shot to the pile, which shows it once it has landed', async () => {
    const start = four(
      { ana: { hand: ['shot'] }, ben: { hand: ['dodge'] } },
      {
        discard: ['beer'],
      },
    );
    const { screen, others } = await play(start, 'cy');
    const pile = screen.getByRole('region', { name: 'Discard pile' });
    others((s) => plays(s, 'ana', 'shot', { target: 'ben' }));
    expect(props().length).toBeGreaterThan(0);
    expect(pile.element().textContent).toContain('Beer');
    await settled();
    await expect.element(pile).toMatchTextContent('Shot');
    await expect.poll(() => props().length).toBe(0);
  });

  it('moves the posters of those it happens to, and leaves them where they were', async () => {
    const start = four({ ana: { hand: ['shot'] }, ben: { hand: ['beer'] } });
    const { others } = await play(start, 'cy');
    const before = poster('ben').getBoundingClientRect();
    others((s) => plays(s, 'ana', 'shot', { target: 'ben' }));
    expect(moving()).toContain(poster('ana'));
    await settled();
    others((s) => givesIn(s, 'ben'));
    expect(moving()).toContain(poster('ben'));
    // The life that is gone falls off.
    expect(moving().some((el) => el.getAttribute('data-life') === 'gone')).toBe(true);
    await settled();
    expect(poster('ben').getBoundingClientRect()).toEqual(before);
    await expect.poll(() => props().length).toBe(0);
  });

  it('never holds up the game: a later scene takes over, and nothing is left behind', async () => {
    const start = four({
      ana: { hand: ['stagecoach', 'barrel', 'scope', 'mustang'] },
    });
    const { screen, others } = await play(start, 'cy');
    for (const card of ['stagecoach', 'barrel', 'scope', 'mustang'] as const) {
      others((s) => plays(s, 'ana', card));
    }
    await settled();
    await expect.poll(() => props().length).toBe(0);
    const laid = screen.getByRole('list', { name: 'In front of Ana' });
    await expect.element(laid).toMatchTextContent(/Barrel.*Scope.*Mustang/);
    for (const card of laid.element().querySelectorAll('[data-card]')) {
      expect(getComputedStyle(card).opacity).toBe('1');
    }
  });

  it('holds up a flipped card for everyone, and can always be played meanwhile', async () => {
    const start = does(
      four({ ana: { hand: ['shot'] }, ben: { table: ['barrel'] } }, { deck: ['5♥'] }),
      'ana',
      { type: 'play', card: 'shot-0', target: 'ben' },
    );
    const { others, screen } = await play(start, 'ana');
    others((s) => does(s, 'ben', { type: 'barrel' }));
    const shout = screen.getByText('Dodged!');
    // Nobody knows yet, while the card is held up.
    expect(getComputedStyle(shout.element()).opacity).toBe('0');
    // Ana needn't wait for it to end the turn.
    await screen.getByRole('button', { name: 'End turn' }).click();
    await expect.element(screen.getByText('Ben looks at three cards')).toBeVisible();
    await settled();
    await expect.poll(() => props().length).toBe(0);
  });
});

describe('with reduced motion', () => {
  it('shows everything in place at once', async () => {
    await commands.reducedMotion(true);
    const start = four({ ana: { hand: ['shot'] }, ben: { hand: ['beer'] } });
    const { screen, others } = await play(start, 'cy');
    others((s) => plays(s, 'ana', 'shot', { target: 'ben' }));
    expect(props()).toHaveLength(0);
    await expect
      .element(screen.getByRole('region', { name: 'Discard pile' }))
      .toMatchTextContent('Shot');
    others((s) => givesIn(s, 'ben'));
    expect(moving()).not.toContain(poster('ben'));
  });

  it('still holds up a flipped card for a moment, without moving it', async () => {
    await commands.reducedMotion(true);
    const start = does(
      four({ ana: { hand: ['shot'] }, ben: { table: ['barrel'] } }, { deck: ['5♥'] }),
      'ana',
      { type: 'play', card: 'shot-0', target: 'ben' },
    );
    const { others } = await play(start, 'cy');
    others((s) => does(s, 'ben', { type: 'barrel' }));
    expect(props()).toHaveLength(1);
    const box = () => props()[0]?.getBoundingClientRect();
    const first = box();
    await new Promise((done) => setTimeout(done, 300));
    expect(box()).toEqual(first);
    await settled();
    await expect.poll(() => props().length).toBe(0);
  });
});
