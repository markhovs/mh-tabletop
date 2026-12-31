import type { GameModule } from '@mh-tabletop/platform';
import { z } from 'zod';

import { game } from './content/game';
import { ROUNDS } from './content/setup';
import { apply, autoMove, legalIntents } from './moves';
import { options } from './options';
import { leadUp } from './pace';
import { create, isLooking } from './state';
import type {
  Carried,
  TempleIntent,
  TempleState,
  TempleSummary,
  TempleView,
} from './types';
import { viewFor } from './view';

const MOST_DOORS = Math.max(...ROUNDS);

const withRole = (s: TempleState, role: TempleSummary['side']) =>
  s.players.filter((p) => s.roles[p] === role);

/** How long an empty seat seems to think, once everything has been shown. */
const THINKS_MS = 1_500;

export const temple: GameModule<TempleState, TempleIntent, TempleView, Carried> = {
  id: 'temple',
  title: game.title,
  minPlayers: 3,
  maxPlayers: 10,
  options,
  intentSchema: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('ready') }),
    z.strictObject({
      type: z.literal('open'),
      of: z.string().max(64),
      door: z
        .int()
        .min(0)
        .max(MOST_DOORS - 1),
    }),
  ]),

  create: (players, seed, _options, carried) => create(players, seed, carried ?? null),
  apply,
  viewFor,
  legalIntents,
  autoMove,
  stepSeconds: (s, turnSec) => turnSec + Math.ceil(leadUp(s) / 1000),
  standInPace: (s) => leadUp(s) + THINKS_MS,

  activePlayers(s) {
    if (s.over !== null) return [];
    return isLooking(s) ? s.players.filter((p) => !s.ready.includes(p)) : [s.key];
  },
  /** Everyone looks at the same time, on one clock. */
  turnKey: (s) => (isLooking(s) ? `look-${s.round}` : `open-${s.opened.length}`),
  result: (s) => (s.over === null ? null : { winners: withRole(s, s.over.side) }),

  carryOver: (s, before) => ({
    goldBy:
      s.opened.findLast(({ found }) => found === 'gold')?.by ?? before?.goldBy ?? null,
  }),
  summarize: (s): TempleSummary | null =>
    s.over === null ? null : { ...s.over, guardians: withRole(s, 'guardian') },
};
