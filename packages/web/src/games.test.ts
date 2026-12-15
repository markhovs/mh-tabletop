import { sandboxGame } from '@mh-tabletop/game-sandbox';
import { themeProblems } from '@mh-tabletop/ui';
import { describe, expect, it } from 'vitest';

import { GAMES, gameEntry, shelf } from './games';

describe('the game registry', () => {
  it('has readable themes for every game', () => {
    for (const game of GAMES) expect(themeProblems(game.theme), game.id).toEqual([]);
  });

  it('takes player counts and timer support from the rules', () => {
    const sandbox = gameEntry('sandbox');
    expect(sandbox?.minPlayers).toBe(sandboxGame.minPlayers);
    expect(sandbox?.maxPlayers).toBe(sandboxGame.maxPlayers);
    expect(sandbox?.timers).toBe(true);
  });

  it('keeps the sandbox off the shelf outside development', () => {
    expect(shelf(false).map((g) => g.id)).not.toContain('sandbox');
    expect(shelf(true).map((g) => g.id)).toContain('sandbox');
  });

  it('loads a game’s table view on demand', async () => {
    const ui = await gameEntry('sandbox')?.load();
    expect(typeof ui?.default.Table).toBe('function');
  });

  it('knows nothing about other ids', () => {
    expect(gameEntry('constructor')).toBeUndefined();
  });
});
