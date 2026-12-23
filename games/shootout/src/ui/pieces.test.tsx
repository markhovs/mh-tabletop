import { owlFor } from '@mh-tabletop/platform';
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
const deck = buildDeck(false, ['base', 'cowtown']).filter((card) => card.endsWith('-0'));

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
  ] as const satisfies readonly (readonly [CardSize, number, number])[]) {
    it(`has room for every name, ${size} at ${width} px`, async () => {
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
        // The drawing is never squeezed out by the name.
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
    // Large, as some systems put every letter on a whole pixel.
    const em = 100;
    for (const room of [6, 20]) {
      const size = titleSize(name, { room, most: 3 }) * em;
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
      expect(width).toBeLessThanOrEqual(room * em + name.length);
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
  borrowed: null,
  spare: null,
  ghost: false,
  distance: 1,
  ...over,
});

/** Ben as Ana sees them, or Ana's own poster. */
async function poster(
  over: Partial<PersonView> = {},
  { seatId = 'ben', name = 'Ben', width = 76, reach = 1, won = false } = {},
) {
  const view: ShootoutView = {
    you: 'ana',
    hand: [],
    role: 'outlaw',
    people: { [seatId]: person(over) },
    turn: { player: 'ana', number: 1 },
    events: null,
    deckCount: 40,
    discard: null,
    settling: [],
    asking: null,
    reach,
    private: [],
    moves: [],
    stuck: {},
    log: [],
    won: won ? { side: 'outlaws', players: [] } : null,
  };
  const screen = await render(
    <div data-testid="poster" style={{ width, height: width * 1.28 }}>
      <Poster
        seatId={seatId}
        name={name}
        owl={owlFor(seatId)}
        view={view}
        layout="compact"
        active={false}
        send={() => {}}
        pending={null}
        connected
      />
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

  it('shows how far away they are, and whether you can hit them from here', async () => {
    const near = await poster({ distance: 2 }, { reach: 2 });
    await expect
      .element(near.screen.getByRole('img', { name: '2 places away, within your reach' }))
      .toHaveTextContent('2');
    await cleanup();
    const far = await poster({ distance: 3 }, { reach: 2 });
    await expect
      .element(far.screen.getByRole('img', { name: '3 places away, out of reach' }))
      .toHaveTextContent('3');
    await cleanup();
    const next = await poster({ distance: 1 });
    await expect
      .element(next.screen.getByRole('img', { name: '1 place away, within your reach' }))
      .toBeVisible();
  });

  it('has no distance for yourself, for someone out or for a watcher', async () => {
    for (const [over, where] of [
      [{ distance: null }, { seatId: 'ana' }],
      [{ distance: null, out: true }, {}],
      [{ distance: null }, {}],
    ] as const) {
      const { root } = await poster(over, where);
      expect(root.querySelector('[aria-label*="away"]')).toBeNull();
      await cleanup();
    }
  });

  it('keeps its numbers readable and apart from each other, however small it is', async () => {
    for (const width of [56, 76, 148]) {
      const { screen } = await poster(
        { distance: 4, role: 'sheriff', cards: 12 },
        { width },
      );
      const marks = ['12 cards in hand', '4 places away, out of reach'].map((name) =>
        screen.getByRole('img', { name }).element(),
      );
      const star = screen.getByRole('img', { name: 'Sheriff' }).element();
      for (const mark of marks) {
        const { fontSize } = getComputedStyle(mark);
        expect(Number.parseFloat(fontSize), `${width}`).toBeGreaterThanOrEqual(11);
      }
      const name = screen.getByText('Ben').element().getBoundingClientRect();
      for (const mark of marks) {
        expect(mark.getBoundingClientRect().bottom, `${width}`).toBeLessThan(
          name.top + 2,
        );
      }
      const [count, far] = marks.map((mark) => mark.getBoundingClientRect());
      expect(far?.right).toBeLessThan(count?.left ?? 0);
      expect(far?.top).toBeGreaterThanOrEqual(star.getBoundingClientRect().bottom - 1);
      await cleanup();
    }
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

  it('leaves everyone’s role uncovered once the game is over', async () => {
    const { screen, root } = await poster({ role: 'outlaw', distance: 2 }, { won: true });
    await expect.element(screen.getByText('Outlaw')).toBeVisible();
    expect(
      root.querySelector('[aria-label*="away"], [aria-label$="in hand"]'),
    ).toBeNull();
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
