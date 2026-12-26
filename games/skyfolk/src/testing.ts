import { none } from './goods';
import { skyfolk } from './rules';
import type { Goods, Held, SkyfolkIntent, SkyfolkState, SkyfolkView } from './types';

type Given = Partial<
  Omit<SkyfolkState, 'homes' | 'bridges' | 'hands' | 'cards' | 'callers'>
> & {
  /** Everyone's cottages, windmills and bridges, by their places. */
  cottages?: Record<string, number[]>;
  windmills?: Record<string, number[]>;
  bridges?: Record<string, number[]>;
  hands?: Record<string, Goods>;
  /** Cards from an earlier turn. */
  cards?: Record<string, Held['kind'][]>;
  callers?: Record<string, number>;
  count?: 3 | 4 | 5 | 6;
};

/**
 * The island of the first flight as a test wants it, p1 to act in their third
 * turn, played move by move. A move that is refused fails the test.
 */
export class Game {
  state: SkyfolkState;

  constructor(given: Given = {}) {
    const {
      cottages = {},
      windmills = {},
      bridges = {},
      hands = {},
      cards = {},
      callers = {},
      count = 3,
      ...rest
    } = given;
    const players = Array.from({ length: count }, (_, i) => `p${i + 1}`);
    const created = skyfolk.create(players, 'given', { board: 'first' });
    const homes = (of: Record<string, number[]>, windmill: boolean) =>
      Object.entries(of).flatMap(([by, places]) =>
        places.map((at) => [at, { by, windmill }] as const),
      );
    this.state = {
      ...created,
      turn: 'p1',
      turns: 3,
      rolled: true,
      step: { kind: 'act' },
      happened: [],
      homes: Object.fromEntries([...homes(cottages, false), ...homes(windmills, true)]),
      bridges: Object.fromEntries(
        Object.entries(bridges).flatMap(([by, places]) => places.map((at) => [at, by])),
      ),
      hands: Object.fromEntries(players.map((p) => [p, hands[p] ?? none()])),
      cards: Object.fromEntries(
        players.map((p) => [p, (cards[p] ?? []).map((kind) => ({ kind, turn: 0 }))]),
      ),
      callers: Object.fromEntries(players.map((p) => [p, callers[p] ?? 0])),
      ...rest,
    };
  }

  try(player: string, intent: SkyfolkIntent) {
    return skyfolk.apply(this.state, player, skyfolk.intentSchema.parse(intent));
  }

  do(player: string, intent: SkyfolkIntent): this {
    const result = this.try(player, intent);
    if (!result.ok) throw new Error(`${player} ${intent.type}: ${result.error.message}`);
    this.state = result.state;
    return this;
  }

  /** Why a move is refused, or `null` when it isn't. */
  refusal(player: string, intent: SkyfolkIntent): string | null {
    const result = this.try(player, intent);
    return result.ok ? null : result.error.code;
  }

  /** Throws the dice until they show this. */
  roll(player: string, number: number): this {
    for (let i = 0; i < 2_000; i++) {
      const before = this.state;
      this.state = { ...before, seed: `dice-${i}` };
      this.do(player, { type: 'roll' });
      const rolled = this.state.happened.findLast((h) => h.type === 'rolled');
      if (rolled !== undefined && rolled.dice[0] + rolled.dice[1] === number) return this;
      this.state = before;
    }
    throw new Error(`the dice never show ${number}`);
  }

  view(player: string | null): SkyfolkView {
    return skyfolk.viewFor(this.state, player);
  }

  hand(player: string): Goods {
    return this.state.hands[player] ?? none();
  }

  get step() {
    return this.state.step;
  }
}
