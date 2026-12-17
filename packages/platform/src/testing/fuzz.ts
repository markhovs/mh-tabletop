import type { GameModule } from '../game';
import type { GameOptions } from '../options';
import { createRng } from '../rng';

const MAX_MOVES = 10_000;

/**
 * Plays `games` random games to the end. Every legal intent must pass the
 * game's schema and be accepted, every game must finish, and replaying the
 * same seed and intents must give the same final state.
 */
export function fuzzGame<S, I, V>(
  game: GameModule<S, I, V>,
  options: { games: number; players: number; seed: string; options?: GameOptions },
): void {
  const players = Array.from({ length: options.players }, (_, i) => `p${i + 1}`);

  for (let g = 0; g < options.games; g++) {
    const rng = createRng(`${options.seed}:${g}`);
    const gameSeed = `${options.seed}-${g}`;
    const log: Array<{ player: string; intent: I }> = [];
    let state = game.create(players, gameSeed, options.options ?? {});

    while (game.result(state) === null) {
      if (log.length >= MAX_MOVES) {
        throw new Error(`game ${g} did not finish within ${MAX_MOVES} moves`);
      }
      const player = game.activePlayers(state)[0];
      if (player === undefined) throw new Error(`game ${g}: running but nobody to move`);
      const legal = game.legalIntents(state, player);
      const intent = legal[rng.int(legal.length || 1)];
      if (intent === undefined)
        throw new Error(`game ${g}: ${player} has no legal intent`);
      if (!game.intentSchema.safeParse(intent).success) {
        throw new Error(
          `game ${g}: legal intent fails the schema: ${JSON.stringify(intent)}`,
        );
      }
      const applied = game.apply(state, player, intent);
      if (!applied.ok) {
        throw new Error(`game ${g}: legal intent refused: ${applied.error.message}`);
      }
      state = applied.state;
      log.push({ player, intent });
    }

    let replayed = game.create(players, gameSeed, options.options ?? {});
    for (const { player, intent } of log) {
      const applied = game.apply(replayed, player, intent);
      if (!applied.ok)
        throw new Error(`game ${g}: replay refused: ${applied.error.message}`);
      replayed = applied.state;
    }
    if (JSON.stringify(replayed) !== JSON.stringify(state)) {
      throw new Error(`game ${g}: replay gave a different final state`);
    }
  }
}
