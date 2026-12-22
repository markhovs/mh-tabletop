import { createRng, type GameModule, readOptions } from '@mh-tabletop/platform';
import { z } from 'zod';

import { options } from './options';
import type { CardId, LogEntry, SandboxIntent, SandboxState, SandboxView } from './types';

const DECK_SIZE = 40;
const HAND_SIZE = 3;
const LOG_SIZE = 10;

const DECK: readonly CardId[] = Array.from(
  { length: DECK_SIZE },
  (_, i) => `c${String(i + 1).padStart(2, '0')}`,
);

/** Cards c01–c40 carry the values 1–10, four of each. */
export function cardValue(card: CardId): number {
  return ((Number(card.slice(1)) - 1) % 10) + 1;
}

const sum = (cards: readonly CardId[]) =>
  cards.reduce((total, c) => total + cardValue(c), 0);
/** A game saved before this could be chosen has the default. */
const rounds = (state: SandboxState) => state.rounds ?? readOptions(options, {}).rounds;
const finished = (state: SandboxState) => state.round > rounds(state);
const current = (state: SandboxState) =>
  finished(state) ? null : (state.players[state.seat] ?? null);

function scores(state: SandboxState): Record<string, number> {
  return Object.fromEntries(state.players.map((p) => [p, sum(state.played[p] ?? [])]));
}

function winners(state: SandboxState): string[] | null {
  if (!finished(state)) return null;
  const totals = scores(state);
  const best = Math.max(...Object.values(totals));
  return state.players.filter((p) => totals[p] === best);
}

function advance(state: SandboxState, entry: Omit<LogEntry, 'move'>): SandboxState {
  const lastSeat = state.seat === state.players.length - 1;
  return {
    ...state,
    log: [...state.log, { ...entry, move: state.moves }].slice(-LOG_SIZE),
    seat: lastSeat ? 0 : state.seat + 1,
    round: lastSeat ? state.round + 1 : state.round,
    moves: state.moves + 1,
  };
}

const fail = (code: string, message: string) => ({
  ok: false as const,
  error: { code, message },
});

/** A small reference game: hidden hands, turns, and a timer-friendly pass. Not for play. */
export const sandboxGame: GameModule<SandboxState, SandboxIntent, SandboxView> = {
  id: 'sandbox',
  title: 'Sandbox',
  minPlayers: 2,
  maxPlayers: 10,
  options,
  intentSchema: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('play'), card: z.string().regex(/^c\d{2}$/) }),
    z.strictObject({ type: z.literal('pass') }),
  ]),

  create(players, seed, chosen) {
    const deck = createRng(seed).shuffle(DECK);
    const hands: Record<string, CardId[]> = {};
    const played: Record<string, CardId[]> = {};
    for (const player of players) {
      hands[player] = deck.splice(0, HAND_SIZE);
      played[player] = [];
    }
    return {
      players: [...players],
      hands,
      played,
      deck,
      round: 1,
      rounds: readOptions(options, chosen).rounds,
      seat: 0,
      moves: 0,
      log: [],
    };
  },

  apply(state, player, intent) {
    if (finished(state)) return fail('finished', 'The game is over.');
    if (player !== current(state)) return fail('not_your_turn', 'It is not your turn.');
    if (intent.type === 'pass') {
      return { ok: true, state: advance(state, { seatId: player, card: null }) };
    }

    const hand = state.hands[player] ?? [];
    if (!hand.includes(intent.card))
      return fail('not_in_hand', 'That card is not in your hand.');
    const [drawn, ...deck] = state.deck;
    const nextHand = hand.filter((c) => c !== intent.card);
    if (drawn !== undefined) nextHand.push(drawn);
    return {
      ok: true,
      state: advance(
        {
          ...state,
          deck,
          hands: { ...state.hands, [player]: nextHand },
          played: {
            ...state.played,
            [player]: [...(state.played[player] ?? []), intent.card],
          },
        },
        { seatId: player, card: intent.card },
      ),
    };
  },

  viewFor(state, viewer) {
    return {
      you: viewer,
      hand: viewer === null ? [] : [...(state.hands[viewer] ?? [])],
      handCounts: Object.fromEntries(
        state.players.map((p) => [p, state.hands[p]?.length ?? 0]),
      ),
      played: Object.fromEntries(
        state.players.map((p) => [p, [...(state.played[p] ?? [])]]),
      ),
      scores: scores(state),
      deckCount: state.deck.length,
      round: Math.min(state.round, rounds(state)),
      active: current(state),
      winners: winners(state),
      log: state.log.map((entry) => ({ ...entry })),
    };
  },

  activePlayers: (state) => {
    const player = current(state);
    return player === null ? [] : [player];
  },
  turnKey: (state) => String(state.moves),
  result: (state) => {
    const won = winners(state);
    return won === null ? null : { winners: won };
  },
  legalIntents(state, player) {
    if (player !== current(state)) return [];
    return [
      { type: 'pass' },
      ...(state.hands[player] ?? []).map((card) => ({ type: 'play' as const, card })),
    ];
  },
  autoMove: () => ({ type: 'pass' }),
  secretsOf: (state, player) => [...(state.hands[player] ?? [])],
};
