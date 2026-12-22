import { type EventId, ends } from '@mh-tabletop/game-shootout/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { clashes } from '../test/crowd';
import { four, play } from '../test/shootout';
import { outside } from '../test/shootout-room';

afterEach(() => page.viewport(414, 896));

/** Ana's turn from its start, while `event` rules. */
const under = (
  event: EventId,
  seats: Parameters<typeof four>[0] = {},
  more: Parameters<typeof four>[1] = {},
) =>
  four(
    { ...seats, ana: { character: 'heal', ...seats.ana } },
    { event, at: 'begin', ...more },
  );

describe('the event in force', () => {
  it('lies on the table with its name, and is read with a tap', async () => {
    const { screen, button, tap } = await play(
      under('thirst', {}, { coming: ['train', 'twelve'] }),
    );
    const event = screen.getByRole('region', { name: 'Event' });
    await expect.element(event).toMatchTextContent(/^Thirst/);
    await tap(button(/^Thirst/).first());
    const sheet = screen.getByRole('dialog', { name: 'Events' });
    await expect.element(sheet).toBeVisible();
    await expect
      .element(sheet)
      .toMatchTextContent(/draw one card less.*Next round.*The Train’s In.*1 more/);
  });

  it('is announced in the first round, before any is in force', async () => {
    const { screen } = await play(four({}, { coming: ['train'] }));
    await expect
      .element(screen.getByRole('region', { name: 'Event' }))
      .toMatchTextContent(/Next round: The Train’s In/);
  });

  it('is not there in a game without events', async () => {
    const { screen } = await play(four({}));
    await expect
      .element(screen.getByRole('region', { name: 'Event' }))
      .not.toBeInTheDocument();
  });

  it('is held up as it arrives, and gone from there soon after', async () => {
    const { button } = await play(
      four({ dana: { character: 'heal' } }, { turn: 'dana', coming: ['doctor'] }),
      'dana',
      [390, 664],
    );
    await button('End turn').click();
    await expect.poll(() => document.querySelector('[data-arrival]')).not.toBeNull();
    expect(document.querySelector('[data-arrival]')?.textContent).toContain('The Doctor');
    await expect
      .poll(() => document.querySelector('[data-arrival]'), { timeout: 8000 })
      .toBeNull();
  });
});

describe('what an event asks', () => {
  it('a suit', async () => {
    const { screen, sent, button, tap } = await play(under('handcuffs'));
    await tap(button('Hearts'));
    expect(sent).toEqual([{ type: 'name', suit: '♥' }]);
    await expect.element(screen.getByText('Your turn: only ♥')).toBeVisible();
  });

  it('a colour, until you stop', async () => {
    const { sent, button, tap } = await play(
      under('red-or-black', {}, { deck: ['K♥', '2♠'] }),
    );
    await tap(button('Red'));
    await tap(button('Stop'));
    expect(sent).toEqual([{ type: 'guess', colour: 'red' }, { type: 'pass' }]);
  });

  it('which cards to swap', async () => {
    const start = under(
      'fresh-horses',
      { ana: { hand: ['shot', 'beer'] } },
      { deck: ['scope', 'mustang'] },
    );
    const { sent, button, card, tap } = await play(start);
    await expect.element(button('Swap')).toBeDisabled();
    await tap(card('Shot'));
    await tap(card('Beer'));
    await tap(button('Swap 2'));
    expect(sent).toEqual([{ type: 'swap', cards: ['shot-0', 'beer-0'] }]);
  });

  it('who gets one of your lives', async () => {
    const { sent, button, tap } = await play(
      under('blood-brothers', { ben: { lives: 2 } }),
    );
    await expect.element(button('Look at Cy')).toBeDisabled();
    await tap(button('Choose Ben'));
    expect(sent).toEqual([{ type: 'give-life', target: 'ben' }]);
  });

  it('whether to become someone else, with their face', async () => {
    const { screen, sent, button, tap } = await play(
      under('fresh-start', { ana: { spare: 'many-shots' } }),
    );
    const bill = screen.getByRole('region', { name: /^Become / });
    await expect.element(bill).toBeVisible();
    expect(bill.element().querySelector('img')).not.toBeNull();
    await tap(button('Become them'));
    expect(sent).toEqual([{ type: 'become' }]);
  });

  it('which green card to give up', async () => {
    const { screen, sent, button, tap } = await play(
      four(
        { dana: { character: 'heal', table: ['barrel', 'scope'] } },
        { turn: 'dana', coming: ['gang'] },
      ),
      'dana',
    );
    await tap(button('End turn'));
    await expect
      .element(screen.getByRole('heading', { name: 'The gang wants a green card' }))
      .toBeVisible();
    (button('Pick up the Barrel').element() as HTMLElement).click();
    await tap(button('Give it up'));
    expect(sent.at(-1)).toEqual({ type: 'take', from: 'dana', card: 'barrel-0' });
  });

  it('whether a shot is for someone or their card', async () => {
    const start = four(
      { ana: { hand: ['shot'] }, ben: { hand: ['dodge'], table: ['scope', 'mustang'] } },
      { event: 'ricochet' },
    );
    const { screen, sent, button, card, tap } = await play(start);
    await tap(card('Shot'));
    await tap(button('Choose Ben'));
    const shelf = screen.getByRole('region', { name: 'Cards to choose from' });
    await tap(shelf.getByRole('button', { name: 'Scope' }));
    await tap(button('Shoot at Scope'));
    expect(sent).toEqual([
      { type: 'play', card: 'shot-0', target: 'ben', take: 'scope-0' },
    ]);
  });
});

describe('what an event does to the table', () => {
  it('every card shows the suit it counts as', async () => {
    const start = four({ ana: { hand: ['K♠'] } }, { event: 'blessing' });
    const { screen } = await play(start);
    const hand = screen.getByRole('group', { name: 'Your hand' });
    await expect.element(hand.getByRole('button', { name: /, K♥$/ })).toBeVisible();
  });

  it('a ghost is no longer crossed out, and holds cards', async () => {
    // Ana's turn ends, and Ben's begins.
    const start = ends(
      four({ ben: { out: true, character: 'heal' } }, { event: 'ghost-town' }),
    );
    const { screen } = await play(start);
    const ben = document.querySelector('[data-poster="ben"]');
    expect(ben?.textContent).toContain('Ghost');
    expect(ben?.querySelector('title')).toBeNull();
    await expect
      .element(screen.getByRole('img', { name: '3 cards in hand' }))
      .toBeVisible();
  });

  it('who is next is marked while turns go the other way', async () => {
    await play(four({}, { event: 'gold-fever' }));
    const next = [...document.querySelectorAll('[data-poster]')].filter((poster) =>
      poster.textContent?.includes('Next'),
    );
    expect(next).toHaveLength(1);
  });

  it('cards on the table are tied up', async () => {
    await play(four({ ben: { table: ['scope'] } }, { event: 'lasso' }));
    expect(document.querySelectorAll('[data-laid="ben"] [data-rope]')).toHaveLength(1);
  });

  it('whoever you look at shows who else they could be', async () => {
    const { screen, button, tap } = await play(
      four({ ben: { character: 'heal', spare: 'many-shots' } }, { event: 'thirst' }),
    );
    await tap(button('Look at Ben'));
    await expect
      .element(screen.getByRole('dialog', { name: 'Ben' }))
      .toMatchTextContent(/Second character/);
  });
});

/** What the sign above your hand is written on; the same is read aloud elsewhere. */
const sign = () => {
  const signs = [...document.querySelectorAll('p')].filter(
    (p) => p.textContent === 'Your turn' && p.offsetWidth > 1,
  );
  if (signs[0] === undefined || signs.length > 1) throw new Error('one sign');
  return signs[0];
};

describe('two buttons beside the sign', () => {
  for (const size of [
    [360, 640],
    [390, 664],
    [740, 340],
    [844, 390],
    [820, 1180],
    [1180, 820],
  ] as const) {
    it(`leave room for it and the hand, at ${size.join('×')}`, async () => {
      const hand = ['shot', 'beer', 'barrel', 'dodge', 'duel', 'scope'];
      const start = four({ ana: { character: 'green-for-cards', hand } });
      const { screen, button } = await play(start, 'ana', size);
      const box = (name: string, element: Element): [string, DOMRect] => [
        name,
        element.getBoundingClientRect(),
      ];
      const things = [
        box('the ability', button('Trade a green card').element()),
        box('End turn', button('End turn').element()),
        box('the sign', sign()),
        box('the hand', screen.getByRole('group', { name: 'Your hand' }).element()),
      ];
      expect(clashes(things)).toEqual([]);
      expect(outside(things, size[0], size[1])).toEqual([]);
      // Enough to read "Your turn" on one line.
      expect(things[2]?.[1].width).toBeGreaterThan(80);
    });
  }
});
