import type { GameModule } from '@mh-tabletop/platform';
import { z } from 'zod';

import { MOST } from './content';
import { game } from './content/game';
import { activePlayers, autoMove, legalIntents, optionalPlayers } from './legal';
import { EDGES, HEXES } from './maps';
import { apply } from './moves';
import { options } from './options';
import { lengthOfAll, stepKey } from './pace';
import { create, latest, pointsOf } from './state';
import {
  type SkyfolkIntent,
  type SkyfolkState,
  type SkyfolkView,
  WONDERS,
} from './types';
import { viewFor } from './view';

const place = z
  .int()
  .min(0)
  .max(EDGES - 1);
const player = z.string().max(64);
const count = z.int().min(0).max(MOST);
const goods = z.tuple([count, count, count, count, count]);
const change = z.int().min(-MOST).max(MOST);
const trade = z.tuple([change, change, change, change, change]);
const good = z.literal([0, 1, 2, 3, 4]);

/** How long an empty seat takes to make up its mind. */
const THINKS_MS = 900;

export const skyfolk: GameModule<SkyfolkState, SkyfolkIntent, SkyfolkView> = {
  id: 'skyfolk',
  title: game.title,
  minPlayers: 3,
  maxPlayers: 6,
  options,
  intentSchema: z.union([
    z.strictObject({ type: z.enum(['begin', 'again', 'roll', 'buy', 'attack', 'end']) }),
    z.strictObject({ type: z.literal('raise') }),
    z.strictObject({ type: z.literal('claim'), wonder: z.enum(WONDERS) }),
    z.strictObject({ type: z.enum(['withdraw', 'retract']) }),
    z.strictObject({
      type: z.literal('place'),
      at: place,
      airship: z.boolean().optional(),
      good: good.nullable().optional(),
    }),
    z.strictObject({ type: z.literal('return'), goods }),
    z.strictObject({ type: z.literal('storm'), to: place }),
    z.strictObject({ type: z.literal('raid'), to: place.nullable() }),
    z.strictObject({
      type: z.literal('steal'),
      from: player,
      kite: z.boolean().optional(),
    }),
    z.strictObject({ type: z.literal('pick'), goods }),
    z.strictObject({ type: z.literal('sail'), from: place, to: place }),
    z.strictObject({
      type: z.literal('build'),
      what: z.enum(['bridge', 'airship', 'cottage', 'windmill']),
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

  /** A flare over a garden, by its hex. */
  signalSchema: z.strictObject({
    flare: z
      .int()
      .min(0)
      .max(HEXES - 1),
  }),

  create: (players, seed, given, _carried, host) => create(players, seed, given, host),
  apply,
  viewFor,
  activePlayers,
  optionalPlayers,
  turnKey: stepKey,
  stepSeconds: ({ shows }, turnSec) => turnSec + Math.ceil(shows / 1000),
  standInPace: (s) => lengthOfAll(latest(s)) + THINKS_MS,
  result: ({ step }) =>
    step.kind === 'over' ? { winners: step.winners ?? [step.winner] } : null,
  summarize: (s) => ({
    points: Object.fromEntries(s.players.map((p) => [p, pointsOf(s, p)])),
  }),
  legalIntents,
  autoMove,
};
