import { blend, contrastRatio, type Hex } from './contrast';

/** The look a game hands the platform frame. Colours are hex so they can be checked. */
export interface GameTheme {
  /** Felt gradient: centre, middle, edge. */
  felt: readonly [Hex, Hex, Hex];
  accent: Hex;
  /** Text on the felt. */
  ink: Hex;
  /** The names of people who watch, told apart from players'. */
  watcher?: Hex;
  cardFace: Hex;
  cardInk: Hex;
  /** A CSS font-family list for titles and numbers. */
  displayFont: string;
  /** An optional texture image laid over the felt. */
  texture?: string;
}

/** Felt and lamplight: the platform's own look, and the default for any game. */
export const gameNightTheme: GameTheme = {
  felt: ['#2f6b5a', '#1d4a3e', '#0f2a24'],
  accent: '#e8b04a',
  ink: '#f4ead3',
  cardFace: '#f4ead3',
  cardInk: '#1d4a3e',
  displayFont: "'Fraunces Variable', Georgia, serif",
};

const TEXT = 4.5;
/** Secondary text is the ink at this strength (`text-ink-muted`); it must still read as body text. */
export const MUTED_INK = 0.9;
const LARGE = 3;

/** For themes that don't choose a colour for watchers. */
const WATCHER: Hex = '#9fd4ff';

/** Every way the theme falls short of readable contrast; empty when it is fine. */
export function themeProblems(theme: GameTheme): string[] {
  const problems: string[] = [];
  for (const [i, felt] of theme.felt.entries()) {
    const ratio = contrastRatio(theme.ink, felt);
    if (ratio < TEXT)
      problems.push(`ink on felt ${i + 1} is ${ratio.toFixed(2)}:1, needs ${TEXT}`);
    const muted = contrastRatio(blend(theme.ink, felt, MUTED_INK), felt);
    if (ratio >= TEXT && muted < TEXT) {
      problems.push(`muted ink on felt ${i + 1} is ${muted.toFixed(2)}:1, needs ${TEXT}`);
    }
  }
  const card = contrastRatio(theme.cardInk, theme.cardFace);
  if (card < TEXT)
    problems.push(`cardInk on cardFace is ${card.toFixed(2)}:1, needs ${TEXT}`);
  const accent = contrastRatio(theme.accent, theme.felt[2]);
  if (accent < LARGE) {
    problems.push(`accent on the felt edge is ${accent.toFixed(2)}:1, needs ${LARGE}`);
  }
  const watcher = contrastRatio(theme.watcher ?? WATCHER, theme.felt[2]);
  if (watcher < TEXT) {
    problems.push(`watcher on the felt edge is ${watcher.toFixed(2)}:1, needs ${TEXT}`);
  }
  return problems;
}

/** The custom properties the table frame reads, for a `style` attribute. */
export function themeStyle(theme: GameTheme): Record<`--og-${string}`, string> {
  return {
    '--og-felt-1': theme.felt[0],
    '--og-felt-2': theme.felt[1],
    '--og-felt-3': theme.felt[2],
    '--og-accent': theme.accent,
    '--og-ink': theme.ink,
    '--og-watcher': theme.watcher ?? WATCHER,
    '--og-card-face': theme.cardFace,
    '--og-card-ink': theme.cardInk,
    '--og-display-font': theme.displayFont,
    '--og-texture':
      theme.texture === undefined ? 'none' : `url(${JSON.stringify(theme.texture)})`,
  };
}
