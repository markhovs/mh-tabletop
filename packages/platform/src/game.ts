import type { ZodType } from 'zod';

import type { GameOption, GameOptions } from './options';
import type { RoomSettings } from './protocol';

export type PlayerId = string;

export interface PlayerRange {
  min: number;
  max: number;
}

export type ApplyResult<S> =
  { ok: true; state: S } | { ok: false; error: { code: string; message: string } };

/**
 * The contract every game implements. Rules are pure and deterministic: all
 * randomness comes from `seed`, and state must be JSON-serialisable so a room
 * can store it and replay its intents exactly.
 *
 * Members are method signatures so a concrete game is assignable to
 * `GameModule<unknown, unknown, unknown>`, which is how rooms hold any game.
 */
export interface GameModule<S, I, V, C = unknown> {
  readonly id: string;
  readonly title: string;
  /** The fewest and most any table of this game seats, whatever its options. */
  readonly minPlayers: number;
  readonly maxPlayers: number;
  /**
   * How many may play with these options, as the host chose them, within
   * `minPlayers` and `maxPlayers`. Those two hold for every table when left out.
   */
  players?(options: GameOptions): PlayerRange;
  /**
   * The rules' version, 1 when left out. Raise it when a game saved under the
   * old rules can't go on under the new ones: tables mid-game then end that
   * game after an update, and start the next one under the new rules.
   */
  readonly version?: number;
  readonly intentSchema: ZodType<I>;
  /**
   * What players may signal to the whole table at any time while they play, such
   * as pointing at something; nothing when left out. A signal is no move: it is
   * never part of the state, and only those who are there see it.
   */
  readonly signalSchema?: ZodType<unknown>;
  /** What the host may choose before a game; nothing when left out. */
  readonly options?: readonly GameOption[];
  /** What a new table begins with, where that isn't the platform's own default. */
  readonly defaults?: Partial<RoomSettings>;
  /**
   * `options` is what the host chose: read it with `readOptions`, which fills in
   * the rest. `carried` is what the games before it at this table passed on.
   * `host` is whoever hosts the table as it starts, for a game that lets them
   * settle something before play. They may leave the table later.
   */
  create(
    players: readonly PlayerId[],
    seed: string,
    options: GameOptions,
    carried?: C | null,
    host?: PlayerId,
  ): S;
  /**
   * What a finished game passes on to the next one at its table, given what it
   * was passed itself. Kept by the room, so it must be JSON-serialisable, and
   * the rules must still understand it after an update.
   */
  carryOver?(state: S, before: C | null): C;
  /**
   * What the table's score keeps of a finished game, beside who played and who
   * won: anything the game's own score wants to show, such as points or sides.
   * Everyone at the table sees it, so it holds only what the end of the game
   * reveals. It must be JSON-serialisable, and stay readable after an update.
   */
  summarize?(state: S): unknown;
  apply(state: S, player: PlayerId, intent: I): ApplyResult<S>;
  /** What one player, or a spectator (`null`), may see. Never another player's secrets. */
  viewFor(state: S, viewer: PlayerId | null): V;
  /** Whose move it is; empty once the game is over. */
  activePlayers(state: S): readonly PlayerId[];
  /** Who else may move now, though nobody waits for them and no clock runs for them. */
  optionalPlayers?(state: S): readonly PlayerId[];
  /** Changes on every new turn, even when the same player moves again. */
  turnKey(state: S): string;
  /** `null` while the game is running. */
  result(state: S): { winners: PlayerId[] } | null;
  /** Every intent `player` may send now; used by fuzz tests and as a fallback. */
  legalIntents(state: S, player: PlayerId): I[];
  /** The move made for a player whose turn timer runs out. Required for timers. */
  autoMove?(state: S, player: PlayerId): I;
  /**
   * How long the current step gets, in seconds, at a table that plays with a
   * clock of `turnSec`; the whole `turnSec` when left out.
   */
  stepSeconds?(state: S, turnSec: number): number;
  /**
   * How long an empty seat takes for its move, in ms, for a game that needs
   * longer than the usual two seconds to show what led up to it.
   */
  standInPace?(state: S): number;
  /** Test-only: tokens that only `player` may ever see, for leak tests. */
  secretsOf?(state: S, player: PlayerId): string[];
}

/** How many may play this game with these options. */
export const playerRange = (
  game: Pick<
    GameModule<unknown, unknown, unknown>,
    'minPlayers' | 'maxPlayers' | 'players'
  >,
  options: GameOptions,
): PlayerRange =>
  game.players?.(options) ?? { min: game.minPlayers, max: game.maxPlayers };
