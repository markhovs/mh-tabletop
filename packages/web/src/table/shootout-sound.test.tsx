import type { ShootoutState } from '@mh-tabletop/game-shootout';
import { answers, does, plays } from '@mh-tabletop/game-shootout/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';

import { settled } from '../test/crowd';
import { four, play } from '../test/shootout';

afterEach(async () => {
  await commands.reducedMotion(false);
  vi.restoreAllMocks();
});

/** Every sound the page starts from now on: recordings, hiss and tones alike. */
function listen() {
  const recordings = vi.spyOn(AudioBufferSourceNode.prototype, 'start');
  const tones = vi.spyOn(AudioScheduledSourceNode.prototype, 'start');
  return () => recordings.mock.calls.length + tones.mock.calls.length;
}

const tap = () => userEvent.click(page.getByRole('heading', { level: 1 }));

// WebKit on Windows has no Web Audio; on every device people use, there is.
describe.runIf(typeof AudioContext !== 'undefined')('the sound of a table', () => {
  it('stays silent until the page is first tapped, and is heard from then on', async () => {
    const start = four({ ana: { hand: ['shot', 'shot'] }, ben: { hand: ['dodge'] } });
    const { others } = await play(start, 'cy');
    const heard = listen();
    others((s) => plays(s, 'ana', 'shot', { target: 'ben' }));
    await settled();
    expect(heard()).toBe(0);

    await tap();
    others((s) => answers(s, 'ben', 'dodge'));
    await expect.poll(heard).toBeGreaterThan(0);
  });

  it('is heard with reduced motion too: only movement is calmed', async () => {
    await commands.reducedMotion(true);
    const start = four({ ana: { hand: ['beer'] } });
    const { others } = await play(start, 'cy');
    await tap();
    const heard = listen();
    others((s) => plays(s, 'ana', 'beer'));
    await expect.poll(heard).toBeGreaterThan(0);
  });

  it('deals the cards you draw into your hand with a sound', async () => {
    const start = four(
      { ana: { character: 'first-from-hand' }, cy: { hand: ['beer'] } },
      { at: 'begin' },
    );
    const { others } = await play(start);
    await tap();
    const heard = listen();
    others((s) => does(s, 'ana', { type: 'draw', from: 'deck' }));
    await expect.poll(heard).toBeGreaterThan(0);
  });

  it('plays the winning side’s tune as the game ends', async () => {
    const start = four({});
    const { others } = await play(start, 'cy');
    await tap();
    const heard = listen();
    // Over without a scene of its own, so only the ending is heard.
    others((s) => ({ ...s, won: { side: 'outlaws', players: ['ben'] } }));
    await expect.poll(heard, { timeout: 3000 }).toBeGreaterThan(0);
  });

  it('is silent when it opens on a game that is already over', async () => {
    const over: ShootoutState = { ...four({}), won: { side: 'law', players: ['ana'] } };
    await play(over, 'cy');
    await tap();
    const heard = listen();
    await new Promise((done) => setTimeout(done, 800));
    expect(heard()).toBe(0);
  });

  it('rings when the turn comes to you', async () => {
    const start = four({});
    const { others } = await play(start, 'cy');
    await tap();
    const heard = listen();
    others((s) => ({ ...s, turn: { ...s.turn, player: 'cy' } }));
    await expect.poll(heard, { timeout: 3000 }).toBeGreaterThan(0);
  });

  it('plays each scene once', async () => {
    const start = four({ ana: { hand: ['beer'] } });
    const { others } = await play(start, 'cy');
    await tap();
    const heard = listen();
    others((s) => plays(s, 'ana', 'beer'));
    await settled();
    const once = heard();
    expect(once).toBeGreaterThan(0);
    await new Promise((done) => setTimeout(done, 300));
    expect(heard()).toBe(once);
  });
});
