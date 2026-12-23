import { afterEach, describe, expect, it, onTestFinished } from 'vitest';
import { commands, page } from 'vitest/browser';

import { clashes, playTable, renderTable, settled } from '../test/crowd';
import { outside, SCREENS } from '../test/shootout-room';
import {
  act,
  begin,
  entry,
  everyoneReady,
  hide,
  opening,
  played,
  type State,
  seenBy,
} from '../test/temple-room';

afterEach(() => page.viewport(414, 896));

const BEN = 'seat_bartholomew';

describe('a new game', () => {
  it('deals the chambers before anything covers them', async () => {
    const { screen } = await playTable(entry, played(begin(4)));
    await expect.element(screen.getByText('Round 1: 5 chambers each')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Got it' }).elements()).toEqual([]);
    await expect.element(screen.getByRole('button', { name: 'Got it' })).toBeVisible();
    expect(screen.getByText('Round 1: 5 chambers each').elements()).toEqual([]);
  });

  it('tells you who you are only once', async () => {
    const start = { ...begin(4), round: 2 };
    const { screen } = await playTable(entry, played(start));
    await expect.element(screen.getByRole('button', { name: 'Ready' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Got it' }).elements()).toEqual([]);
  });

  it('shows who you are, then what you have, and waits for the others', async () => {
    await page.viewport(1280, 800);
    const start = begin(4);
    const { screen, others } = await playTable(entry, played(start));
    const role = start.roles.seat_ana === 'guardian' ? 'a guardian' : 'an adventurer';
    await expect
      .element(screen.getByRole('heading', { name: `You are ${role}` }))
      .toBeVisible();
    await screen.getByRole('button', { name: 'Got it' }).click();
    await expect
      .element(screen.getByRole('heading', { name: 'Your chambers' }))
      .toBeVisible();
    await screen.getByRole('button', { name: 'Ready' }).click();
    await expect
      .element(screen.getByRole('heading', { name: 'Your chambers' }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByText('Bartholomew, Cleo and Dev are still looking'))
      .toBeVisible();
    others((state) => ({ ...everyoneReady(state), key: BEN }));
    await expect.element(screen.getByText('Bartholomew has the key')).toBeVisible();
  });

  it('shows what is behind your doors sorted, never in their order', async () => {
    let start = begin(4);
    for (const [door, what] of (
      ['empty', 'gold', 'fire', 'empty', 'gold'] as const
    ).entries())
      start = hide(start, 'seat_ana', door, what);
    const { screen } = await playTable(entry, played(start));
    await screen.getByRole('button', { name: 'Got it' }).click();
    const doors = screen.getByRole('list', { name: 'Your chambers' }).getByRole('img');
    expect(doors.elements().map((door) => door.getAttribute('aria-label'))).toEqual([
      'Gold',
      'Gold',
      'Fire',
      'Empty',
      'Empty',
    ]);
  });

  it('needs nothing from someone who watches', async () => {
    const { screen } = await renderTable(entry, seenBy(begin(4), null));
    await expect.element(screen.getByText(/are still looking/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Got it' }).elements()).toEqual([]);
    expect(screen.getByText('You have').elements()).toEqual([]);
  });
});

/** Ana, who has met herself, says she knows what she has. */
async function sayReady({
  screen,
}: Pick<Awaited<ReturnType<typeof playTable>>, 'screen'>) {
  await screen.getByRole('button', { name: 'Ready' }).click();
}
const lookingAgain = (players: number): State => ({ ...begin(players), round: 2 });

describe('looking at what you have', () => {
  it.each([
    ['', false, 2_400],
    [', with less motion', true, 900],
  ])('ends however late the answer comes%s', async (_, calm, answersIn) => {
    await commands.reducedMotion(calm);
    onTestFinished(() => commands.reducedMotion(false));
    const table = await playTable(entry, played(lookingAgain(4)), { answersIn });
    await sayReady(table);
    await expect
      .element(table.screen.getByText('Bartholomew, Cleo and Dev are still looking'))
      .toBeVisible();
    expect(
      table.screen.getByRole('heading', { name: 'Your chambers' }).elements(),
    ).toEqual([]);
  });

  it('is over for you when you said so, also when others are answered first', async () => {
    const table = await playTable(entry, played(lookingAgain(4)), { answersIn: 1_500 });
    await sayReady(table);
    table.others((state) => act(state, BEN, { type: 'ready' }));
    expect(table.screen.getByRole('button', { name: 'Ready' }).elements()).toEqual([]);
    await expect
      .element(table.screen.getByText('Cleo and Dev are still looking'))
      .toBeVisible();
  });

  it('can be said again when the connection was lost with the answer', async () => {
    const table = await playTable(entry, played(lookingAgain(4)), { answersIn: 60_000 });
    await sayReady(table);
    table.connect(false);
    table.connect(true);
    await expect
      .element(table.screen.getByRole('button', { name: 'Ready' }))
      .toBeEnabled();
  });

  it('keeps doors shut until your own are closed', async () => {
    await page.viewport(1280, 800);
    const start = { ...everyoneReady(lookingAgain(4), ['seat_ana']), key: 'seat_ana' };
    const table = await playTable(entry, played(start));
    await sayReady(table);
    const doors = table.screen.getByRole('button', { name: /^Open chamber/ });
    await expect
      .element(table.screen.getByRole('heading', { name: 'Your chambers' }))
      .toBeVisible();
    expect(doors.elements()).toEqual([]);
    await expect.element(doors.first()).toBeVisible();
    expect(
      table.screen.getByRole('heading', { name: 'Your chambers' }).elements(),
    ).toEqual([]);
  });

  it('is where the keyboard is, unless you are writing', async () => {
    const { screen } = await playTable(entry, played(begin(4)));
    await expect.element(screen.getByRole('region', { name: /^You are/ })).toHaveFocus();
    await screen.getByRole('button', { name: 'Got it' }).click();
    await expect
      .element(screen.getByRole('region', { name: 'Your chambers' }))
      .toHaveFocus();
    await screen.getByRole('button', { name: 'Ready' }).click();
    await expect
      .element(screen.getByRole('region', { name: 'Your chambers' }))
      .toHaveFocus();
  });
});

describe('opening a chamber', () => {
  it('is not disturbed by news that is not about the game', async () => {
    await page.viewport(1280, 800);
    const { screen, others } = await playTable(entry, played(opening(4)));
    const door = screen.getByRole('button', { name: 'Open chamber 3' }).first();
    await expect.element(door).toBeVisible();
    const before = door.element() as HTMLElement;
    before.focus();
    others((state) => ({ ...state }));
    expect(document.activeElement).toBe(before);
  });

  it('puts the sheet away for good when the table moves for you', async () => {
    await page.viewport(390, 664);
    const { screen, others } = await playTable(entry, played(opening(6)));
    await screen.getByRole('button', { name: 'Choose Cleo' }).click();
    const sheet = screen.getByRole('dialog', { name: 'Cleo’s chambers' });
    await expect.element(sheet).toBeVisible();
    others((state) => act(state, 'seat_ana', { type: 'open', of: BEN, door: 0 }));
    await expect.element(screen.getByText('Bartholomew has the key')).toBeVisible();
    others((state) => ({ ...state, key: 'seat_ana' }));
    await expect
      .element(screen.getByRole('button', { name: 'Choose Cleo' }))
      .toBeVisible();
    expect(sheet.elements()).toEqual([]);
  });

  it('takes one tap on a large screen, and shows what was in it only after the slab moved', async () => {
    await page.viewport(1280, 800);
    const start = hide(opening(4), BEN, 2, 'gold');
    const { screen } = await playTable(entry, played(start));
    await expect
      .element(screen.getByText('You have the key. Open a chamber'))
      .toBeVisible();
    const seat = screen.getByRole('group', { name: 'Bartholomew’s chambers' });
    await seat.getByRole('button', { name: 'Open chamber 3' }).click();
    await expect
      .element(screen.getByText('You open Bartholomew’s chamber'))
      .toBeVisible();
    expect(
      screen.getByRole('img', { name: `Gold found: 0 of 6` }).elements(),
    ).toHaveLength(1);
    expect(screen.getByText('Gold!').elements()).toEqual([]);
    await expect.element(screen.getByText('Gold!')).toBeVisible();
    await expect
      .element(screen.getByRole('img', { name: 'Gold found: 1 of 6' }))
      .toBeVisible();
    await expect
      .element(seat.getByRole('img', { name: 'Gold', exact: true }))
      .toBeVisible();
    await expect.element(screen.getByText('Bartholomew has the key')).toBeVisible();
    expect(screen.getByRole('button', { name: /^Open chamber/ }).elements()).toEqual([]);
  });

  it('takes a player first on a phone, then one of their doors', async () => {
    await page.viewport(390, 664);
    const { screen } = await playTable(entry, played(opening(10)));
    await expect
      .element(screen.getByText('You have the key. Choose a player'))
      .toBeVisible();
    await screen.getByRole('button', { name: 'Choose Cleo' }).click();
    const sheet = screen.getByRole('dialog', { name: 'Cleo’s chambers' });
    await sheet.getByRole('button', { name: 'Open chamber 5' }).click();
    await expect.element(sheet).not.toBeInTheDocument();
    await expect.element(screen.getByText('You open Cleo’s chamber')).toBeVisible();
  });

  it('keeps the opened chamber over everyone’s doors, also as fire flares up', async () => {
    await page.viewport(390, 664);
    const start = { ...hide(opening(6), 'seat_cleo', 0, 'fire'), key: BEN };
    const { screen, others } = await playTable(entry, played(start));
    await expect.element(screen.getByText('Bartholomew has the key')).toBeVisible();
    others((state) => act(state, BEN, { type: 'open', of: 'seat_cleo', door: 0 }));
    await expect.element(screen.getByText('Fire!')).toBeVisible();
    const veil = document.querySelector<HTMLElement>('[data-part="veil"]');
    const door = document.querySelector<HTMLElement>('[data-door="seat_finn:0"]');
    if (veil === null || door === null) throw new Error('a door in the dark');
    // Both let taps through; for once they take them, to tell which is on top.
    for (const { style } of [veil, door]) style.pointerEvents = 'auto';
    const { x, y } = door.getBoundingClientRect();
    expect(document.elementFromPoint(x + 5, y + 5)).toBe(veil);
  });

  it('is only for whoever has the key', async () => {
    await page.viewport(1280, 800);
    const { screen } = await playTable(entry, played({ ...opening(4), key: BEN }));
    await expect.element(screen.getByText('Bartholomew has the key')).toBeVisible();
    expect(screen.getByRole('button', { name: /^Open chamber/ }).elements()).toEqual([]);
  });

  it('counts down what you have when it is yours', async () => {
    await page.viewport(1280, 800);
    let start = { ...opening(4), key: BEN };
    for (const door of [0, 1, 2, 3, 4]) start = hide(start, 'seat_ana', door, 'empty');
    const { screen, others } = await playTable(entry, played(start));
    await expect.element(screen.getByText('5 empty')).toBeVisible();
    others((state) => act(state, BEN, { type: 'open', of: 'seat_ana', door: 1 }));
    await expect
      .element(screen.getByText('Bartholomew opens your chamber'))
      .toBeVisible();
    await expect.element(screen.getByText('4 empty')).toBeVisible();
  });

  it('still shows what was found to those who asked for less motion', async () => {
    await commands.reducedMotion(true);
    onTestFinished(() => commands.reducedMotion(false));
    const start = hide({ ...opening(4), key: BEN }, 'seat_cleo', 0, 'fire');
    const { screen, others } = await playTable(entry, played(start));
    await expect.element(screen.getByText('Bartholomew has the key')).toBeVisible();
    others((state) => act(state, BEN, { type: 'open', of: 'seat_cleo', door: 0 }));
    await expect.element(screen.getByText('Fire!')).toBeVisible();
    await expect.element(screen.getByText('Cleo has the key')).toBeVisible();
  });
});

describe('the end of a round', () => {
  it('puts out a torch, deals again, and has you look', async () => {
    await page.viewport(1280, 800);
    const last = { ...hide(opening(4), 'seat_cleo', 0, 'empty'), left: 1, key: BEN };
    const { screen, others } = await playTable(entry, played(last));
    await expect.element(screen.getByRole('img', { name: 'Round 1 of 4' })).toBeVisible();
    others((state) => act(state, BEN, { type: 'open', of: 'seat_cleo', door: 0 }));
    await expect.element(screen.getByText('Round 1 is over')).toBeVisible();
    await expect.element(screen.getByText('Round 2: 4 chambers each')).toBeVisible();
    await expect
      .element(screen.getByRole('heading', { name: 'Your chambers' }))
      .toBeVisible();
    await expect.element(screen.getByRole('img', { name: 'Round 2 of 4' })).toBeVisible();
  });
});

describe('the end of the game', () => {
  it('plays on the stage before the result says who everyone was', async () => {
    await page.viewport(1280, 800);
    const start = { ...hide(opening(4), BEN, 0, 'fire'), key: 'seat_cleo' };
    start.found = { ...start.found, fire: 1 };
    const { screen, others } = await playTable(entry, played(start));
    await expect.element(screen.getByText('Cleo has the key')).toBeVisible();
    others((state) => act(state, 'seat_cleo', { type: 'open', of: BEN, door: 0 }));
    await expect.element(screen.getByText('This could end it…')).toBeVisible();
    await expect.element(screen.getByText('Fire!')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Rematch' }).elements()).toEqual([]);
    await expect.element(screen.getByRole('button', { name: 'Rematch' })).toBeVisible();
    // The stage has said it, and leaves it to the result.
    await expect.poll(() => document.querySelectorAll('[data-ending] li').length).toBe(0);
    const people = screen.getByRole('list', { name: 'Who was who' });
    expect(people.getByRole('listitem').elements()).toHaveLength(4);
    await expect
      .element(screen.getByRole('heading', { name: 'The guardians win' }))
      .toBeVisible();
  });
});

describe.each(SCREENS)('the ending at %i×%i', (width, height) => {
  it('has room for ten', async () => {
    await page.viewport(width, height);
    const start = { ...hide(opening(10), BEN, 0, 'gold'), key: 'seat_cleo' };
    start.found = { ...start.found, gold: 9 };
    const { screen, others } = await playTable(entry, played(start));
    await expect.element(screen.getByText('Cleo has the key')).toBeVisible();
    others((state) => act(state, 'seat_cleo', { type: 'open', of: BEN, door: 0 }));
    const ending = () => [...document.querySelectorAll('[data-ending] :is(h2, p, li)')];
    await expect.poll(() => ending().length).toBe(12);
    const boxes = ending().map((el): [string, DOMRect] => [
      el.textContent ?? '',
      el.getBoundingClientRect(),
    ]);
    expect(outside(boxes, width, height)).toEqual([]);
  });
});

/** Everything on the table that must stay apart, by name. */
const placed = () =>
  [...document.querySelectorAll('[data-place], [data-seat-anchor]')].map(
    (el): [string, DOMRect] => [
      el.getAttribute('data-place') ?? el.getAttribute('data-seat-anchor') ?? '',
      el.getBoundingClientRect(),
    ],
  );

describe.each(SCREENS)('a table at %i×%i', (width, height) => {
  it.each([3, 6, 10])('has room for %i', async (players) => {
    await page.viewport(width, height);
    const { screen } = await renderTable(entry, seenBy(opening(players)));
    await expect.element(screen.getByText(/^You have the key/)).toBeVisible();
    await document.fonts.ready;
    await settled();
    const things = placed();
    // Everyone, the board, the line, and your chambers.
    expect(things).toHaveLength(players + 3);
    expect(clashes(things)).toEqual([]);
    expect(outside(things, width, height)).toEqual([]);
    for (const line of document.querySelectorAll('[data-place="say"]')) {
      expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth);
    }
    for (const target of screen
      .getByRole('button', { name: /^(Choose|Open chamber)/ })
      .elements()) {
      const box = target.getBoundingClientRect();
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(40);
    }
  });

  it.each(['Got it', 'Ready'])('has “%s” in reach', async (name) => {
    await page.viewport(width, height);
    const { screen } = await playTable(entry, played(begin(10)));
    const button = screen.getByRole('button', { name });
    if (name === 'Ready') await screen.getByRole('button', { name: 'Got it' }).click();
    await expect.element(button).toBeVisible();
    await settled();
    const card = button.element().closest('section');
    if (card === null) throw new Error('the button is on a card');
    expect(outside([[name, card.getBoundingClientRect()]], width, height)).toEqual([]);
  });
});
