import { does, givesIn, plays } from '@mh-tabletop/game-shootout/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { commands, page } from 'vitest/browser';

import { settled } from '../test/crowd';
import { four, play, type State } from '../test/shootout';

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

describe('shots and dodges', () => {
  /** Ana has shot at Ben, as Ben or someone else sees it. */
  const shotAtBen = (you: 'ana' | 'ben' | 'cy' | 'dana', size?: [number, number]) =>
    play(
      does(four({ ana: { hand: ['shot'] }, ben: { hand: ['dodge'] } }), 'ana', {
        type: 'play',
        card: 'shot-0',
        target: 'ben',
      }),
      you,
      size,
    );
  const dodges = (s: State) => does(s, 'ben', { type: 'answer', card: 'dodge-0' });
  const shout = () => {
    const found = [...document.querySelectorAll('[data-scene] *')].find(
      (el) => el.childElementCount === 0 && el.textContent === 'Dodged!',
    );
    if (found === undefined) throw new Error('someone dodged');
    return found;
  };
  /** Stops everything that moves at a moment, in ms from its beginning. */
  const stopAt = (time: number) => {
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = time;
    }
  };
  const letGo = () => {
    for (const animation of document.getAnimations()) animation.finish();
  };
  const middle = (el: Element) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  };

  // Ben sits below the table, to the left, across and to the right.
  it.each(['ben', 'ana', 'dana', 'cy'] as const)(
    'says it on the poster of who dodged, as %s sees it on a tall phone',
    async (you) => {
      const { others } = await shotAtBen(you, [390, 844]);
      const at = middle(poster('ben'));
      const { width } = poster('ben').getBoundingClientRect();
      others(dodges);
      stopAt(600);
      const said = middle(shout());
      expect(Math.abs(said.x - at.x)).toBeLessThan(width / 4);
      expect(Math.abs(said.y - at.y)).toBeLessThan(width / 2);
      const { left, right } = shout().getBoundingClientRect();
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(390);
      letGo();
    },
  );

  it('leaves time to read it', async () => {
    const { others } = await shotAtBen('cy');
    others(dodges);
    for (const time of [480, 800, 1100]) {
      stopAt(time);
      expect(getComputedStyle(shout()).opacity).toBe('1');
    }
    letGo();
  });

  it('leaves the flash of a shot long enough to be seen', async () => {
    const start = four({ ana: { hand: ['shot'] }, ben: { hand: ['dodge'] } });
    const { others } = await play(start, 'cy');
    others((s) => plays(s, 'ana', 'shot', { target: 'ben' }));
    const flash = document.querySelector('[data-scene] polygon')?.closest('div');
    if (flash == null) throw new Error('a shot flashes');
    for (const time of [370, 500]) {
      stopAt(time);
      expect(getComputedStyle(flash).opacity).toBe('1');
    }
    letGo();
  });

  it('fires a gatling all over the room', async () => {
    const start = four({ ana: { hand: ['gatling'] }, ben: { hand: ['dodge'] } });
    const { others } = await play(start, 'cy');
    others((s) => plays(s, 'ana', 'gatling'));
    stopAt(800);
    const flashes = [...document.querySelectorAll('[data-scene] svg[viewBox^="-50"]')];
    const places = flashes.map((flash) => Math.round(middle(flash).x));
    expect(places).toHaveLength(3);
    expect(new Set(places).size).toBe(3);
    letGo();
  });

  it('is not cut off by whatever is done next', async () => {
    const { others } = await shotAtBen('cy');
    others(dodges);
    const said = shout();
    others((s) => does(s, 'ana', { type: 'end' }));
    expect(said.isConnected).toBe(true);
    expect(said.getAnimations()).toHaveLength(1);
    await settled();
    await expect.poll(() => document.querySelectorAll('[data-scene] > *').length).toBe(0);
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
