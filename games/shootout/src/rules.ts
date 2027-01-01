import type { GameModule } from '@mh-tabletop/platform';
import { z } from 'zod';

import { autoMove, stepSeconds } from './auto';
import { type Carried, carryOver } from './carry';
import { characters } from './content/characters';
import { game } from './content/game';
import { refusals } from './content/messages';
import { deal } from './content/roles';
import { create } from './create';
import { legalIntents, optionalPlayers } from './legal';
import { move } from './moves';
import { defaults, options, players } from './options';
import { heldUp } from './pace';
import { summaryOf } from './score';
import { run } from './steps';
import type { CharacterId, Intent, ShootoutState, ShootoutView } from './types';
import { secretsOf, viewFor } from './view';

const zId = z.string().max(64);
const zCharacter = z.custom<CharacterId>(
  (value) => typeof value === 'string' && Object.hasOwn(characters, value),
);

export const intentSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('play'),
    card: zId,
    target: zId.exactOptional(),
    take: zId.exactOptional(),
    pay: zId.exactOptional(),
  }),
  z.strictObject({ type: z.literal('answer'), card: zId }),
  z.strictObject({ type: z.literal('barrel') }),
  z.strictObject({ type: z.literal('give-in') }),
  z.strictObject({ type: z.literal('draw'), from: zId }),
  z.strictObject({ type: z.literal('pick'), card: zId }),
  z.strictObject({ type: z.literal('take'), from: zId, card: zId }),
  z.strictObject({
    type: z.literal('ability'),
    cards: z.array(zId).max(2).exactOptional(),
    target: zId.exactOptional(),
  }),
  z.strictObject({ type: z.literal('borrow'), character: zCharacter }),
  z.strictObject({
    type: z.literal('use'),
    card: zId,
    target: zId.exactOptional(),
    take: zId.exactOptional(),
  }),
  z.strictObject({ type: z.literal('heal'), cards: z.tuple([zId, zId]) }),
  z.strictObject({ type: z.literal('discard'), cards: z.array(zId).max(80) }),
  z.strictObject({ type: z.literal('end') }),
  z.strictObject({ type: z.literal('pass') }),
  z.strictObject({ type: z.literal('drink') }),
  z.strictObject({ type: z.literal('give-life'), target: zId }),
  z.strictObject({ type: z.literal('become') }),
  z.strictObject({ type: z.literal('guess'), colour: z.enum(['red', 'black']) }),
  z.strictObject({ type: z.literal('swap'), cards: z.array(zId).max(80) }),
  z.strictObject({ type: z.literal('name'), suit: z.enum(['♠', '♥', '♦', '♣']) }),
  z.strictObject({ type: z.literal('keep-playing') }),
]);

/** A copy that can be changed without touching the original. */
function copy(s: ShootoutState): ShootoutState {
  const people = Object.entries(s.people).map(([id, p]) => [
    id,
    { ...p, hand: [...p.hand], table: [...p.table] },
  ]);
  return {
    ...s,
    people: Object.fromEntries(people),
    deck: [...s.deck],
    discard: [...s.discard],
    fell: [...s.fell],
    events:
      s.events === null
        ? null
        : { ...s.events, coming: [...s.events.coming], left: [...s.events.left] },
    turn: { ...s.turn, laid: [...s.turn.laid] },
    steps: s.steps.map((step) => ({ ...step })),
  };
}

const turnKey = (s: ShootoutState) => String(s.steps.at(-1)?.n ?? 'over');

/** How long an empty seat seems to think, once everything has been read. */
const THINKS_MS = 2_000;

const counts = Object.keys(deal).map(Number);

export const shootout: GameModule<ShootoutState, Intent, ShootoutView, Carried> = {
  id: 'shootout',
  title: game.title,
  version: 4,
  minPlayers: Math.min(...counts),
  maxPlayers: Math.max(...counts),
  players,
  intentSchema,
  options,
  defaults,
  create(players, seed, chosen, carried) {
    const s = create(players, seed, chosen, carried);
    run(s);
    return s;
  },
  carryOver,
  summarize: summaryOf,
  apply(state, player, intent) {
    const s = copy(state);
    const result = move(s, player, intent);
    if (typeof result === 'string') {
      return { ok: false, error: { code: result, message: refusals[result] } };
    }
    result();
    run(s);
    const shown = heldUp(s.log.filter(({ id }) => id > state.logged));
    s.held = shown + (turnKey(s) === turnKey(state) ? (state.held ?? 0) : 0);
    return { ok: true, state: s };
  },
  viewFor,
  activePlayers(s) {
    const step = s.steps.at(-1);
    return step === undefined ? [] : [step.player];
  },
  optionalPlayers,
  turnKey,
  result: (s) => (s.won === null ? null : { winners: s.won.players }),
  legalIntents,
  autoMove,
  stepSeconds,
  standInPace: (s) => THINKS_MS + (s.held ?? 0),
  secretsOf,
};
