import { mutiny } from '@mh-tabletop/game-mutiny';
import { sandboxGame } from '@mh-tabletop/game-sandbox';
import { shootout } from '@mh-tabletop/game-shootout';
import { skyfolk } from '@mh-tabletop/game-skyfolk';
import { temple } from '@mh-tabletop/game-temple';
import { DEFAULT_SETTINGS, owlFor, playerRange } from '@mh-tabletop/platform';
import { themeProblems } from '@mh-tabletop/ui';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';

import { GAMES, gameEntry, shelf } from './games';

describe('the game registry', () => {
  it('has readable themes for every game', () => {
    for (const game of GAMES) expect(themeProblems(game.theme), game.id).toEqual([]);
  });

  it('takes player counts and timer support from the rules', () => {
    for (const rules of [sandboxGame, temple, mutiny, skyfolk]) {
      const entry = gameEntry(rules.id);
      expect(entry?.minPlayers).toBe(rules.minPlayers);
      expect(entry?.maxPlayers).toBe(rules.maxPlayers);
      expect(entry?.timers).toBe(true);
    }
  });

  it('seats as many as the rules do for each choice of options', () => {
    const entry = gameEntry('shootout');
    if (entry === undefined) throw new Error('no shootout');
    expect([entry.minPlayers, entry.maxPlayers]).toEqual([
      shootout.minPlayers,
      shootout.maxPlayers,
    ]);
    for (const options of [{}, { cowtown: true }]) {
      expect(playerRange(entry, options)).toEqual(playerRange(shootout, options));
    }
  });

  it('offers exactly the options each game’s rules know, and begins as they suggest', () => {
    for (const rules of [sandboxGame, shootout, temple, mutiny, skyfolk]) {
      expect(gameEntry(rules.id)?.options).toBe(rules.options);
      expect(gameEntry(rules.id)?.defaults).toBe(rules.defaults);
    }
  });

  it('offers the sandbox only in development', () => {
    expect(shelf(false).map((g) => g.id)).toEqual([
      'shootout',
      'temple',
      'mutiny',
      'skyfolk',
    ]);
    expect(shelf(true).map((g) => g.id)).toEqual([
      'shootout',
      'temple',
      'mutiny',
      'skyfolk',
      'sandbox',
    ]);
  });

  it('loads a game’s table view on demand', async () => {
    const ui = await gameEntry('sandbox')?.load();
    expect(typeof ui?.default.Table).toBe('function');
  });

  it('styles every game’s table with the app’s stylesheet', async () => {
    const ui = await gameEntry('sandbox')?.load();
    if (ui === undefined) throw new Error('the sandbox loads');
    const state = sandboxGame.create(['seat_a', 'seat_b'], 'styles', {});
    const view = sandboxGame.viewFor(state, 'seat_a');
    const screen = await render(
      createElement(ui.default.Table, {
        view,
        room: {
          code: 'ABCD2345',
          gameId: 'sandbox',
          phase: 'playing',
          you: 'seat_a',
          watcher: null,
          watchers: [],
          password: false,
          hostSeatId: 'seat_a',
          seats: [
            {
              id: 'seat_a',
              name: 'Ana',
              owl: owlFor('seat_a'),
              connected: true,
              ready: true,
              open: false,
            },
            {
              id: 'seat_b',
              name: 'Ben',
              owl: owlFor('seat_b'),
              connected: true,
              ready: true,
              open: false,
            },
          ],
          settings: DEFAULT_SETTINGS,
          turn: null,
          game: view,
          result: null,
          scores: [],
          gameNumber: 1,
          endedBy: null,
          claims: [],
          moves: [],
          players: ['seat_a', 'seat_b'],
        },
        you: 'seat_a',
        send: () => {},
        pending: null,
        refusal: null,
        layout: 'compact',
        connected: true,
        stage: { width: 390, height: 700, unit: 16, piece: 1 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
        seats: {},
        signals: { send: () => true, follow: () => () => {} },
        resultShown: false,
        showResult: () => {},
      }),
    );
    // A class only the sandbox uses (its card backs) must exist in the app's CSS.
    const deck = screen.getByRole('region', { name: 'Deck' }).element();
    const back = deck.querySelector('span > span');
    if (back === null) throw new Error('the deck shows card backs');
    expect(getComputedStyle(back).backgroundImage).toContain('repeating-linear-gradient');
  });

  it('styles games with the theme itself: Tailwind’s names for it are not in the built app', () => {
    const sheets = import.meta.glob<string>('../../../games/*/src/**/*.css', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(Object.keys(sheets).length).toBeGreaterThan(10);
    const wrong = Object.keys(sheets).filter((file) =>
      /var\(--(?:color|font)-/.test(sheets[file] ?? ''),
    );
    expect(wrong).toEqual([]);
  });

  it('knows nothing about other ids', () => {
    expect(gameEntry('constructor')).toBeUndefined();
  });
});
