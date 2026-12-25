import type { GameModule } from '@mh-tabletop/platform';
import { z } from 'zod';

import { SUPPLY } from './content';
import { game } from './content/game';
import { activePlayers, autoMove, legalIntents, optionalPlayers } from './legal';
import { apply } from './moves';
import { options } from './options';
import { lengthOfAll } from './pace';
import { create, pointsOf } from './state';
import type { SkyfolkIntent, SkyfolkState, SkyfolkView } from './types';
import { viewFor } from './view';

const place = z.int().min(0).max(100);
const player = z.string().max(64);
const count = z.int().min(0).max(SUPPLY);
const goods = z.tuple([count, count, count, count, count]);
const change = z.int().min(-SUPPLY).max(SUPPLY);
const trade = z.tuple([change, change, change, change, change]);
const good = z.literal([0, 1, 2, 3, 4]);

/** How long an empty seat takes to make up its mind. */
const THINKS_MS = 900;

/** How long the table shows what led to this step, in ms. */
const leadUp = ({ happened, total, before }: SkyfolkState) =>
  total === before ? 0 : lengthOfAll(happened.slice(before - total));

export const skyfolk: GameModule<SkyfolkState, SkyfolkIntent, SkyfolkView> = {
  id: 'skyfolk',
  title: game.title,
  minPlayers: 3,
  maxPlayers: 4,
  options,
  intentSchema: z.union([
    z.strictObject({ type: z.enum(['begin', 'again', 'roll', 'buy', 'end']) }),
    z.strictObject({ type: z.enum(['withdraw', 'retract']) }),
    z.strictObject({ type: z.literal('place'), at: place }),
    z.strictObject({ type: z.literal('return'), goods }),
    z.strictObject({ type: z.literal('storm'), to: place }),
    z.strictObject({ type: z.literal('steal'), from: player }),
    z.strictObject({
      type: z.literal('build'),
      what: z.enum(['bridge', 'cottage', 'windmill']),
      at: place,
    }),
    z.strictObject({
      type: z.literal('play'),
      card: z.enum(['stormcaller', 'builders']),
    }),
    z.strictObject({ type: z.literal('play'), card: z.literal('windfall'), goods }),
    z.strictObject({ type: z.literal('play'), card: z.literal('gathering'), good }),
    z.strictObject({ type: z.enum(['supply', 'offer', 'propose']), trade }),
    z.strictObject({
      type: z.literal('answer'),
      offer: z.int().min(0),
      yes: z.boolean(),
    }),
    z.strictObject({ type: z.literal('decline'), with: player }),
    z.strictObject({ type: z.literal('deal'), with: player, trade }),
  ]),

  create: (players, seed, given, _carried, host) => create(players, seed, given, host),
  apply,
  viewFor,
  activePlayers,
  optionalPlayers,
  // The clock is for a whole turn; what interrupts it has a clock of its own.
  turnKey: ({ turns, step }) =>
    [
      turns,
      step.kind,
      'placed' in step ? step.placed : '',
      'round' in step ? step.round : '',
    ].join('.'),
  stepSeconds: (s, turnSec) => turnSec + Math.ceil(leadUp(s) / 1000),
  standInPace: (s) => leadUp(s) + THINKS_MS,
  result: ({ step }) => (step.kind === 'over' ? { winners: [step.winner] } : null),
  summarize: (s) => ({
    points: Object.fromEntries(s.players.map((p) => [p, pointsOf(s, p)])),
  }),
  legalIntents,
  autoMove,
};
