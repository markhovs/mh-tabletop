import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-react';

import '@fontsource/holtwood-one-sc';
import '@fontsource/old-standard-tt';
import '@fontsource/old-standard-tt/700.css';

import { cards } from '../content/cards';
import { characters } from '../content/characters';
import { roles } from '../content/roles';
import { buildDeck, kindOf } from '../deck';
import type { CharacterId, PersonView, Role, ShootoutView } from '../types';
import { CardFace, type CardSize } from './CardFace';
import { titleSize } from './fit';
import { Poster } from './Poster';

afterEach(cleanup);

/** One of each card. */
const deck = buildDeck(false).filter((card) => card.endsWith('-0'));

/** Everything in `root` whose text is wider or taller than the room it has. */
function spilled(root: Element) {
  const problems: string[] = [];
  for (const el of root.querySelectorAll('span, b, p')) {
    if (el.children.length > 0 || el.textContent === '') continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const { width } = range.getBoundingClientRect();
    // A letter's own box is taller than its line, and lines are what is laid out.
    const { height } = el.getBoundingClientRect();
    const room = (el.parentElement ?? el).getBoundingClientRect();
    if (width > room.width + 1 || height > room.height + 1) {
      problems.push(`${el.textContent}: ${width} × ${height} px`);
    }
  }
  return problems;
}

describe('a card', () => {
  for (const [size, width, height] of [
    ['hand', 64, 96],
    ['hand', 120, 180],
    ['large', 220, 308],
    ['large', 300, 420],
  ] as const satisfies readonly (readonly [CardSize, number, number])[]) {
    it(`has room for every name and text, ${size} at ${width} px`, async () => {
      const screen = await render(
        deck.map((card) => (
          <div key={card} data-testid={card} style={{ width, height }}>
            <CardFace card={card} size={size} />
          </div>
        )),
      );
      await document.fonts.ready;
      for (const card of deck) {
        const root = screen.getByTestId(card).element();
        expect(root.textContent).toContain(cards[kindOf(card)].name);
        expect(spilled(root), card).toEqual([]);
        // The drawing is never squeezed out by the words.
        const art = root.querySelector('img')?.getBoundingClientRect();
        expect((art?.height ?? 0) / height, card).toBeGreaterThan(0.4);
      }
    });
  }
});

describe('a title', () => {
  it.each([
    'Shot',
    'Stagecoach',
    'General Store',
    'Undertaker Crane',
    'The Extraordinarily Long Afternoon',
    'WWWWWWWW',
  ])('“%s” is as wide as it is expected to be, at most', async (name) => {
    for (const room of [60, 200]) {
      const size = titleSize(name, { room: room / 10, most: 3 }) * 10;
      const screen = await render(
        <span
          data-testid="title"
          style={{ font: `${size}px 'Holtwood One SC'`, whiteSpace: 'nowrap' }}
        >
          {name}
        </span>,
      );
      await document.fonts.ready;
      const { width } = screen.getByTestId('title').element().getBoundingClientRect();
      expect(width).toBeLessThanOrEqual(room + 1);
      await cleanup();
    }
  });
});

const person = (over: Partial<PersonView> = {}): PersonView => ({
  character: 'heal',
  lives: 3,
  maxLives: 4,
  cards: 5,
  table: [],
  role: null,
  out: false,
  distance: 1,
  ...over,
});

/** Ben as Ana sees them, or Ana's own poster. */
async function poster(
  over: Partial<PersonView> = {},
  { seatId = 'ben', name = 'Ben', width = 76 } = {},
) {
  const view: ShootoutView = {
    you: 'ana',
    hand: [],
    role: 'outlaw',
    people: { [seatId]: person(over) },
    turn: { player: 'ana', number: 1 },
    deckCount: 40,
    discard: null,
    asking: null,
    private: [],
    moves: [],
    log: [],
    won: null,
  };
  const screen = await render(
    <div data-testid="poster" style={{ width, height: width * 1.28 }}>
      <Poster seatId={seatId} name={name} view={view} layout="compact" active={false} />
    </div>,
  );
  await document.fonts.ready;
  return { screen, root: screen.getByTestId('poster').element() };
}

describe('a poster', () => {
  it('shows who they are, their lives and how many cards they hold', async () => {
    const { screen } = await poster();
    await expect.element(screen.getByText('Ben')).toBeVisible();
    await expect
      .element(screen.getByRole('img', { name: characters.heal.name }))
      .toBeVisible();
    await expect.element(screen.getByRole('img', { name: '3 of 4 lives' })).toBeVisible();
    await expect
      .element(screen.getByRole('img', { name: '5 cards in hand' }))
      .toBeVisible();
  });

  it('keeps a role to itself until it is known', async () => {
    const { root } = await poster();
    for (const { name } of Object.values(roles))
      expect(root.textContent).not.toContain(name);
  });

  it('gives the sheriff away by a star', async () => {
    const { screen } = await poster({ role: 'sheriff' });
    await expect.element(screen.getByRole('img', { name: 'Sheriff' })).toBeVisible();
  });

  it('tells you your own role, and not how many cards you can see yourself', async () => {
    const { screen, root } = await poster({ role: 'renegade' }, { seatId: 'ana' });
    await expect.element(screen.getByText('Renegade')).toBeVisible();
    expect(root.querySelector('[aria-label$="in hand"]')).toBeNull();
  });

  it('crosses out whoever is out, and says who they were', async () => {
    const { screen } = await poster({ out: true, lives: 0, cards: 0, role: 'outlaw' });
    await expect
      .element(screen.getByRole('img', { name: 'Out of the game' }))
      .toBeVisible();
    await expect.element(screen.getByText('Outlaw')).toBeVisible();
  });

  it.each(Object.keys(roles) as Role[])('has room for the %s’s role', async (role) => {
    for (const width of [64, 148]) {
      const { root } = await poster({ role }, { seatId: 'ana', width });
      expect(root.textContent).toContain(roles[role].name);
      expect(spilled(root)).toEqual([]);
      await cleanup();
    }
  });

  it('shows a long name whole', async () => {
    for (const name of ['Ben', 'Bartholomew', 'Maximiliana']) {
      const { screen, root } = await poster({}, { name });
      const { scrollWidth, clientWidth } = screen.getByText(name).element();
      expect(scrollWidth, name).toBeLessThanOrEqual(clientWidth);
      expect(spilled(root)).toEqual([]);
      await cleanup();
    }
  });

  it('has a face for every character', async () => {
    for (const id of Object.keys(characters) as CharacterId[]) {
      const { screen } = await poster({ character: id });
      const face = screen.getByRole('img', { name: characters[id].name });
      await expect.element(face).toBeVisible();
      await cleanup();
    }
  });
});
