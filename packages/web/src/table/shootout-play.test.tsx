import { shootout } from '@mh-tabletop/game-shootout';
import { does, held, type TestSeat, table } from '@mh-tabletop/game-shootout/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { gameEntry } from '../games';
import { playTable, settled } from '../test/crowd';
import { playingView } from '../test/fixtures';

const found = gameEntry('shootout');
if (found === undefined) throw new Error('the game is registered');
const entry = found;

type State = ReturnType<typeof table>;
const NAMES = { ana: 'Ana', ben: 'Ben', cy: 'Cy', dana: 'Dana' } as const;

/** Four at the table, Ana first, who is also the sheriff. */
const four = (
  seats: Partial<Record<keyof typeof NAMES, TestSeat>>,
  more: Parameters<typeof table>[1] = {},
) => table({ ana: {}, ben: {}, cy: {}, dana: {}, ...seats }, more);

/** The real page for `you`, with the real rules behind it. */
async function play(
  start: State,
  you: keyof typeof NAMES | null = 'ana',
  [width, height]: readonly [number, number] = [390, 664],
) {
  await page.viewport(width, height);
  const sent: unknown[] = [];
  const { screen } = await playTable(entry, {
    start,
    view: (state: State) =>
      playingView({
        gameId: 'shootout',
        phase: state.won === null ? 'playing' : 'finished',
        result: shootout.result(state),
        you,
        watcher: you === null ? 'watcher' : null,
        seats: Object.entries(NAMES).map(([id, name]) => ({
          id,
          name,
          connected: true,
          ready: true,
          open: false,
        })),
        players: Object.keys(NAMES),
        hostSeatId: 'ana',
        turn: {
          activeSeatIds: [...shootout.activePlayers(state)],
          deadline: null,
          seconds: null,
        },
        game: shootout.viewFor(state, you),
      }),
    move: (state: State, intent) => {
      sent.push(intent);
      return does(state, you ?? '', intent as Parameters<typeof does>[2]);
    },
  });
  await expect.element(screen.getByRole('region', { name: 'Deck' })).toBeVisible();
  await document.fonts.ready;
  await settled();
  const button = (name: string | RegExp) => screen.getByRole('button', { name });
  const card = (name: string) =>
    screen
      .getByRole('group', { name: 'Your hand' })
      .getByRole('button', { name: `${name},`, exact: false });
  const tap = async (it: ReturnType<typeof button>) => {
    await it.click();
    await settled();
  };
  return { screen, sent, button, card, tap };
}

afterEach(() => page.viewport(414, 896));

describe('your turn', () => {
  for (const size of [
    [390, 664],
    [844, 390],
    [1180, 820],
  ] as const) {
    it(`shoots whoever you tap after lifting a shot, at ${size.join('×')}`, async () => {
      const start = four({ ana: { hand: ['shot'] }, ben: { hand: ['dodge'] } });
      const { screen, sent, button, card, tap } = await play(start, 'ana', size);
      await tap(card('Shot'));
      await expect
        .element(screen.getByText('Tap a lit player', { exact: false }))
        .toBeVisible();
      // Cy sits across the table, out of reach.
      await expect.element(button('Look at Cy')).toBeDisabled();
      await tap(button('Choose Ben'));
      expect(sent).toEqual([{ type: 'play', card: 'shot-0', target: 'ben' }]);
      await expect.element(screen.getByText('You shoot at Ben')).toBeVisible();
    });

    it(`shoots whoever a shot is dropped on, at ${size.join('×')}`, async () => {
      const start = four({ ana: { hand: ['shot'] }, ben: { hand: ['dodge'] } });
      const { sent, button, card } = await play(start, 'ana', size);
      const ben = button('Look at Ben').element();
      await userEvent.dragAndDrop(card('Shot'), ben, { steps: 12 });
      await expect
        .poll(() => sent)
        .toEqual([{ type: 'play', card: 'shot-0', target: 'ben' }]);
    });
  }

  it('plays a card without a target by its button, by a second tap, or by dropping it on the table', async () => {
    const start = four({ ana: { hand: ['stagecoach', 'barrel', 'scope'] } });
    const { screen, sent, button, card, tap } = await play(start);
    await tap(card('Stagecoach'));
    await expect.element(screen.getByText('Draw two cards.')).toBeVisible();
    await tap(button('Play it'));
    await tap(card('Barrel'));
    await tap(card('Barrel'));
    await userEvent.dragAndDrop(
      card('Scope'),
      screen.getByRole('region', { name: 'Deck' }),
      { steps: 12 },
    );
    await expect.poll(() => sent.length).toBe(3);
    expect(sent).toEqual([
      { type: 'play', card: 'stagecoach-0' },
      { type: 'play', card: 'barrel-0' },
      { type: 'play', card: 'scope-0' },
    ]);
    await expect
      .element(screen.getByRole('list', { name: 'In front of you' }))
      .toMatchTextContent(/Barrel.*Scope/);
  });

  it('says why a card can’t be played, and puts it down at a tap beside it', async () => {
    const start = four({ ana: { hand: ['barrel'], table: ['barrel'] } });
    const { screen, sent, button, card } = await play(start);
    await card('Barrel').click({ force: true });
    const why = screen.getByText('You already have one of those on the table.');
    await expect.element(why).toBeVisible();
    await expect.element(button('Play it')).not.toBeInTheDocument();
    await button('Put it down').click({ position: { x: 10, y: 300 } });
    await expect.element(why).not.toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('takes the card you choose from someone, after a look at it', async () => {
    const start = four({
      ana: { hand: ['drop'] },
      cy: { hand: ['shot', 'shot'], table: ['barrel', 'scope'] },
    });
    const { screen, sent, button, card, tap } = await play(start);
    await tap(card('Drop It!'));
    await tap(button('Choose Cy'));
    await expect.element(screen.getByText('Which of Cy’s cards?')).toBeVisible();
    const shelf = screen.getByRole('region', { name: 'Cards to choose from' });
    expect(shelf.getByRole('button').elements()).toHaveLength(3);
    await tap(shelf.getByRole('button', { name: 'A card from the hand' }));
    await expect.element(screen.getByText('Any of 2', { exact: false })).toBeVisible();
    await tap(shelf.getByRole('button', { name: 'Scope' }));
    await tap(button('Drop it!'));
    expect(sent).toEqual([
      { type: 'play', card: 'drop-0', target: 'cy', take: 'scope-0' },
    ]);
    await expect.element(shelf).not.toBeInTheDocument();
  });

  it('can be played with the keyboard alone', async () => {
    const start = four({ ana: { hand: ['shot'] }, ben: { hand: ['dodge'] } });
    const { sent, button, card } = await play(start);
    (card('Shot').element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    const ben = button('Choose Ben');
    await expect.element(ben).toBeVisible();
    (ben.element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    expect(sent).toEqual([{ type: 'play', card: 'shot-0', target: 'ben' }]);
  });

  it('lets go of a card with Escape', async () => {
    const { screen, card, tap } = await play(four({ ana: { hand: ['beer'] } }));
    await tap(card('Beer'));
    const bill = screen.getByRole('region', { name: 'Beer' });
    await expect.element(bill).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect.element(bill).not.toBeInTheDocument();
  });

  it('discards what is too many before it ends', async () => {
    const start = four({ ana: { lives: 1, hand: ['shot', 'beer', 'duel'] } });
    const { screen, sent, button, card, tap } = await play(start);
    await tap(button('End turn'));
    await expect.element(screen.getByText('Discard 2 cards')).toBeVisible();
    await tap(card('Beer'));
    await tap(button('Discard it'));
    await expect.element(screen.getByText('Discard a card')).toBeVisible();
    await tap(card('Duel'));
    await tap(card('Duel'));
    expect(sent).toEqual([
      { type: 'end' },
      { type: 'discard', card: 'beer-0' },
      { type: 'discard', card: 'duel-0' },
    ]);
  });
});

describe('when you are shot at', () => {
  const shot = (ben: TestSeat) =>
    // The next card that is flipped is no heart.
    does(four({ ana: { hand: ['shot'] }, ben }, { deck: ['2♦'] }), 'ana', {
      type: 'play',
      card: 'shot-0',
      target: 'ben',
    });

  it('has your dodge up already, so that one tap plays it', async () => {
    const start = shot({ hand: ['beer', 'dodge'] });
    const { screen, sent, card, tap } = await play(start, 'ben');
    const question = screen.getByRole('region', { name: 'Ana shoots at you' });
    await expect.element(question).toBeVisible();
    await expect.element(card('Dodge')).toHaveAttribute('aria-pressed', 'true');
    await tap(card('Dodge'));
    expect(sent).toEqual([{ type: 'answer', card: 'dodge-0' }]);
    await expect.element(question).not.toBeInTheDocument();
  });

  it('lets you try the barrel, and then take the hit', async () => {
    const start = shot({ hand: ['beer'], table: ['barrel'] });
    const { screen, sent, button, tap } = await play(start, 'ben');
    await tap(button('Try the barrel'));
    await expect.element(button('Try the barrel')).not.toBeInTheDocument();
    await tap(button('Take the hit'));
    expect(sent).toEqual([{ type: 'barrel' }, { type: 'give-in' }]);
    await expect.element(screen.getByRole('img', { name: '3 of 4 lives' })).toBeVisible();
  });
});

describe('choosing', () => {
  it('takes a card from the store', async () => {
    const start = does(four({ ana: { hand: ['store'] } }), 'ana', {
      type: 'play',
      card: 'store-0',
    });
    const [open = ''] = shootout.viewFor(start, 'ana').asking?.open ?? [];
    const { screen, sent, button, tap } = await play(start);
    const shelf = screen.getByRole('region', { name: 'Cards to choose from' });
    await tap(shelf.getByRole('button').first());
    await tap(button('Take it'));
    expect(sent).toEqual([{ type: 'pick', card: open }]);
    // Now it is Ben's turn to take one, and Ana still sees what is left.
    expect(shelf.getByRole('button').elements()).toHaveLength(3);
    await expect.element(screen.getByText('Ben takes a card')).toBeVisible();
  });

  it('shows the store to someone who only watches', async () => {
    const start = does(four({ ana: { hand: ['store'] } }), 'ana', {
      type: 'play',
      card: 'store-0',
    });
    const { screen } = await play(start, null);
    const shelf = screen.getByRole('region', { name: 'Cards to choose from' });
    for (const one of shelf.getByRole('button').all()) {
      await expect.element(one).toBeDisabled();
    }
  });

  it('draws the first card from the hand of whoever you tap', async () => {
    const start = four(
      { ana: { character: 'first-from-hand' }, cy: { hand: ['beer'] } },
      { at: 'begin' },
    );
    const { sent, button, tap } = await play(start);
    await expect.element(button('From the deck')).toBeVisible();
    await tap(button('Choose Cy'));
    expect(sent).toEqual([{ type: 'draw', from: 'cy' }]);
  });

  it('pays for a life with two cards', async () => {
    const start = four({
      ana: { character: 'heal', lives: 2, hand: ['shot', 'duel', 'beer'] },
    });
    const { screen, sent, button, card, tap } = await play(start);
    await tap(card('Duel'));
    await tap(button('Pay for a life'));
    await expect.element(button('Gain a life')).toBeDisabled();
    await tap(card('Shot'));
    await tap(button('Gain a life'));
    expect(sent).toEqual([{ type: 'heal', cards: ['duel-0', 'shot-0'] }]);
    await expect
      .element(
        screen
          .getByRole('region', { name: 'Your seat' })
          .getByRole('img', { name: '3 of 4 lives' }),
      )
      .toBeVisible();
  });
});

describe('a closer look', () => {
  it('tells who someone is, what their cards do, and the weapon everyone has', async () => {
    const start = four({
      ana: { hand: ['shot'] },
      ben: { character: 'heal', table: ['mustang'] },
    });
    const { screen, button, tap } = await play(start);
    await tap(button('Look at Ben'));
    const sheet = screen.getByRole('dialog', { name: 'Ben' });
    for (const text of [
      'Doc Tully',
      'At any time, discards two cards to gain a life.',
      'Everyone sees you one place further away.',
      'Colt.',
      'Their role is a secret.',
      'Still in the game: Sheriff, 2 × Outlaw, Renegade',
    ]) {
      await expect.element(sheet.getByText(text, { exact: false })).toBeVisible();
    }
    await tap(sheet.getByRole('button', { name: 'Close' }));
    await tap(button('Look at You'));
    await expect
      .element(screen.getByRole('dialog', { name: 'You' }).getByText('Sheriff.'))
      .toBeVisible();
  });

  it('is there off turn, too, as is reading your cards', async () => {
    const start = four({ ben: { hand: ['shot'] } });
    const { screen, sent, card, button, tap } = await play(start, 'ben');
    await card('Shot').click({ force: true });
    await expect.element(screen.getByRole('region', { name: 'Shot' })).toBeVisible();
    await tap(button('Look at Ana'));
    await expect.element(screen.getByRole('dialog', { name: 'Ana' })).toBeVisible();
    expect(sent).toEqual([]);
    expect(held(start, 'ben', 'shot')).toBe('shot-0');
  });
});

describe('around the table', () => {
  it('reveals who someone was as soon as they are out, and tells so in the log', async () => {
    const start = four({ ana: { hand: ['shot'] }, ben: { lives: 1 } });
    const { screen, button, card, tap } = await play(start);
    await expect
      .element(screen.getByText('Outlaw', { exact: true }))
      .not.toBeInTheDocument();
    await tap(card('Shot'));
    await tap(button('Choose Ben'));
    await expect.element(screen.getByText('Outlaw', { exact: true })).toBeVisible();
    await expect
      .element(screen.getByRole('img', { name: 'Out of the game' }))
      .toBeVisible();
    await tap(button('Log'));
    const lines = screen.getByRole('dialog').getByRole('listitem');
    await expect
      .poll(() => lines.elements().map((line) => line.textContent))
      .toEqual([
        'Ana plays Shot on Ben',
        'Ben loses a life',
        'Ben is out, thanks to Ana. Role: Outlaw',
        'Ana draws 3 cards',
      ]);
  });

  for (const size of [
    [360, 640],
    [844, 390],
    [1180, 820],
  ] as const) {
    it(`turns everyone’s role over at the end, at ${size.join('×')}`, async () => {
      const start = four({
        ana: { hand: ['shot'] },
        ben: { lives: 1 },
        cy: { role: 'renegade', out: true },
        dana: { role: 'deputy' },
      });
      const { screen, button, card, tap } = await play(start, 'ana', size);
      await tap(card('Shot'));
      await tap(button('Choose Ben'));
      await expect
        .element(screen.getByRole('heading', { name: 'The law wins' }))
        .toBeVisible();
      const people = screen
        .getByRole('list', { name: 'Who was who' })
        .getByRole('listitem');
      await expect
        .poll(() => people.elements().map((person) => person.textContent))
        .toEqual([
          'SheriffYouWon',
          'OutlawBenOut of the game',
          'RenegadeCyOut of the game',
          'DeputyDanaWon',
        ]);
      const rematch = button('Rematch');
      rematch.element().scrollIntoView();
      await expect.element(rematch).toBeInViewport();
    });
  }

  it('explains the game, with every card, character and role', async () => {
    const { screen, button, tap } = await play(four({}));
    await tap(button('Menu'));
    await tap(button('How to play'));
    const sheet = screen.getByRole('dialog');
    await expect.element(sheet.getByText('You draw two cards.')).toBeVisible();
    for (const [list, entry] of [
      ['The roles', 'Keep the sheriff alive.'],
      ['All cards', 'Shoot at everyone else.'],
      ['All characters', 'Draws a card for every life lost.'],
    ] as const) {
      await sheet.getByText(list, { exact: true }).click();
      await expect.element(sheet.getByText(entry, { exact: false })).toBeVisible();
    }
  });
});
