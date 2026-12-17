import { describe, expect, it } from 'vitest';

import { gameNightTheme, themeProblems, themeStyle } from './theme';

describe('the Game Night theme', () => {
  it('meets the contrast rules', () => {
    expect(themeProblems(gameNightTheme)).toEqual([]);
  });
});

describe('themeProblems', () => {
  it('names text that is too faint on the felt', () => {
    const problems = themeProblems({ ...gameNightTheme, ink: '#2f6b5a' });
    expect(problems.some((p) => p.includes('ink'))).toBe(true);
  });

  it('names muted text that is too faint on the felt, even when full-strength text is fine', () => {
    const problems = themeProblems({ ...gameNightTheme, ink: '#ede3cc' });
    expect(problems).toEqual([expect.stringContaining('muted ink on felt 1')]);
  });

  it('names card text that is too faint on the card', () => {
    const problems = themeProblems({ ...gameNightTheme, cardInk: '#efe3c6' });
    expect(problems.some((p) => p.includes('cardInk'))).toBe(true);
  });

  it('names a colour for watchers that can’t be read in the chat', () => {
    const problems = themeProblems({ ...gameNightTheme, watcher: '#1d4a3e' });
    expect(problems).toEqual([expect.stringContaining('watcher')]);
  });

  it('names an accent that disappears into the felt', () => {
    const problems = themeProblems({ ...gameNightTheme, accent: '#1d4a3e' });
    expect(problems.some((p) => p.includes('accent'))).toBe(true);
  });
});

describe('themeStyle', () => {
  it('turns a theme into the custom properties the frame reads', () => {
    expect(themeStyle(gameNightTheme)).toEqual({
      '--og-felt-1': '#2f6b5a',
      '--og-felt-2': '#1d4a3e',
      '--og-felt-3': '#0f2a24',
      '--og-accent': '#e8b04a',
      '--og-ink': '#f4ead3',
      '--og-watcher': '#9fd4ff',
      '--og-card-face': '#f4ead3',
      '--og-card-ink': '#1d4a3e',
      '--og-display-font': gameNightTheme.displayFont,
      '--og-texture': 'none',
    });
  });

  it('wraps a texture in url()', () => {
    expect(themeStyle({ ...gameNightTheme, texture: '/felt.png' })['--og-texture']).toBe(
      'url("/felt.png")',
    );
  });
});
