import type { GameModule } from '@mh-tabletop/platform';
import { z } from 'zod';

import { game } from './content/game';
import { activePlayers, autoMove, legalIntents } from './legal';
import { apply } from './moves';
import { defaults, options } from './options';
import { lengthOfAll } from './pace';
import { create, isIn } from './state';
import {
  ACTS,
  type Carried,
  CHARACTERS,
  type MutinyIntent,
  type MutinyState,
  type MutinyView,
} from './types';
import { viewFor } from './view';

/** How long a claim may be thought about; a turn has the whole clock. */
const REACTION_SEC = 20;

const step = z.int().min(0);
const player = z.string().max(64);
const who = z.enum(CHARACTERS);

/** How long an empty seat seems to think, once everything was shown. */
const THINKS_MS = 2_000;

/** How long the table shows what led to the question that is asked now, in ms. */
const leadUp = ({ happened, before }: MutinyState) => lengthOfAll(happened.slice(before));

export const mutiny: GameModule<MutinyState, MutinyIntent, MutinyView, Carried> = {
  id: 'mutiny',
  title: game.title,
  minPlayers: 2,
  maxPlayers: 6,
  options,
  defaults,
  intentSchema: z.discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('act'),
      step,
      act: z.enum(ACTS),
      at: player.optional(),
    }),
    z.strictObject({ type: z.literal('pass'), step }),
    z.strictObject({ type: z.literal('challenge'), step, of: player }),
    z.strictObject({ type: z.literal('block'), step, who }),
    z.strictObject({ type: z.literal('show'), step, yes: z.boolean() }),
    z.strictObject({ type: z.literal('lose'), step, card: z.int().min(0).max(1) }),
    z.strictObject({
      type: z.literal('keep'),
      step,
      cards: z.array(z.int().min(0).max(3)).min(1).max(2),
    }),
    z.strictObject({ type: z.literal('pick'), step, who }),
  ]),

  create: (players, seed, given, carried) =>
    create(players, seed, given, carried ?? null),
  apply,
  viewFor,
  activePlayers,
  legalIntents,
  autoMove,
  /** Everyone who is asked the same thing answers on the same clock. */
  turnKey: (s) => `ask-${s.asked}`,
  result: (s) =>
    s.step.kind === 'over' ? { winners: s.players.filter((p) => isIn(s, p)) } : null,

  stepSeconds(s, turnSec) {
    const shown = Math.ceil(leadUp(s) / 1000);
    const { kind } = s.step;
    const whole = kind === 'act' || kind === 'exchange' || kind === 'pick';
    return shown + (whole ? turnSec : Math.min(turnSec, REACTION_SEC));
  },
  standInPace: (s) => leadUp(s) + THINKS_MS,

  carryOver: (s, before) => ({
    winner: s.players.find((p) => isIn(s, p)) ?? before?.winner ?? null,
  }),
};
