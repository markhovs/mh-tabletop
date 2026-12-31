import { describe, expect, it } from 'vitest';

import { chunkName, tableScripts } from './table-scripts';

describe('the name of a built script', () => {
  it('says whose table it draws', () => {
    expect(chunkName('D:/code/games/chess/src/ui/index.tsx')).toBe(
      'assets/table-chess-[hash].js',
    );
    expect(chunkName('D:\\code\\games\\chess\\src\\ui\\index.tsx')).toBe(
      'assets/table-chess-[hash].js',
    );
  });

  it('says whose settings it shows', () => {
    expect(chunkName('D:/code/games/chess/src/ui/settings/index.ts')).toBe(
      'assets/settings-chess-[hash].js',
    );
  });

  it('is its own for everything else', () => {
    expect(chunkName('/code/packages/web/src/routes/index.tsx')).toBe(
      'assets/[name]-[hash].js',
    );
    expect(chunkName(null)).toBe('assets/[name]-[hash].js');
  });
});

describe('the scripts of each table', () => {
  const built = {
    'index-aaaaaaaa.js': 'const page=()=>import(`./play-bbbbbbbb.js`)',
    'play-bbbbbbbb.js':
      'import{r}from"./index-aaaaaaaa.js";const ui={chess:()=>import(`./table-chess-cc_c-ccc.js`),go:()=>import("./table-go-dddddddd.js")}',
    'table-chess-cc_c-ccc.js':
      'import{h}from"./hand-eeeeeeee.js";import"./board-ffffffff.js"',
    'table-go-dddddddd.js': "import{h}from'./hand-eeeeeeee.js'",
    'hand-eeeeeeee.js': 'export const h=1',
    'board-ffffffff.js': 'export const b=1',
  };

  it('are all but those only other tables load', () => {
    expect(tableScripts(built, ['index-aaaaaaaa.js'])).toEqual({
      chess: [
        'index-aaaaaaaa.js',
        'play-bbbbbbbb.js',
        'table-chess-cc_c-ccc.js',
        'hand-eeeeeeee.js',
        'board-ffffffff.js',
      ],
      go: [
        'index-aaaaaaaa.js',
        'play-bbbbbbbb.js',
        'table-go-dddddddd.js',
        'hand-eeeeeeee.js',
      ],
    });
  });

  it('count a game’s own settings for that game alone', () => {
    const scripts = tableScripts(
      {
        ...built,
        'index-aaaaaaaa.js':
          'import(`./play-bbbbbbbb.js`);const own=()=>import(`./settings-chess-hhhhhhhh.js`)',
        'settings-chess-hhhhhhhh.js': 'import"./maps-iiiiiiii.js"',
        'maps-iiiiiiii.js': '',
      },
      ['index-aaaaaaaa.js'],
    );
    expect(scripts.chess).toContain('settings-chess-hhhhhhhh.js');
    expect(scripts.chess).toContain('maps-iiiiiiii.js');
    expect(scripts.go).toHaveLength(4);
  });

  it('leave no script uncounted', () => {
    expect(() =>
      tableScripts({ ...built, 'lost-gggggggg.js': '' }, ['index-aaaaaaaa.js']),
    ).toThrow('lost-gggggggg.js');
  });

  it('are asked of a build with tables in it', () => {
    expect(() =>
      tableScripts({ 'index-aaaaaaaa.js': '' }, ['index-aaaaaaaa.js']),
    ).toThrow('no table');
  });
});
