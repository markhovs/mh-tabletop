import { mutiny } from './rules';
import { CHARACTERS, type Character, type MutinyIntent, type MutinyState } from './types';

/** An intent without the number of its question, which `Game` fills in. */
type Unnumbered<I> = I extends unknown ? Omit<I, 'step'> : never;
export type Answer = Unnumbered<MutinyIntent>;

export interface Given {
  /** Everyone's crew, in turn order; those lost are marked with a `-`. */
  hands: string[];
  cells?: number[];
}

const NAMES: Record<string, Character> = {
  q: 'quartermaster',
  s: 'saboteur',
  m: 'smuggler',
  v: 'envoy',
  e: 'engineer',
};

/** `'q -s'` is a quartermaster, and a saboteur who was lost. */
const read = (hand: string) =>
  hand.split(' ').map((card) => {
    const who = NAMES[card.replace('-', '')];
    if (who === undefined) throw new Error(`nobody is called ${card}`);
    return { who, lost: card.startsWith('-') };
  });

/** A game as it stands, played move by move; a move that is refused fails the test. */
export class Game {
  state: MutinyState;

  constructor({ hands, cells = [] }: Given) {
    const players = hands.map((_, i) => `p${i + 1}`);
    const created = mutiny.create(players, 'given', {}, { winner: 'p1' });
    const held = hands.map(read);
    const deck = CHARACTERS.flatMap((who) => {
      const out = held.flat().filter((card) => card.who === who).length;
      return Array.from({ length: 3 - out }, () => who);
    });
    this.state = {
      ...created,
      deck,
      hands: Object.fromEntries(players.map((p, i) => [p, held[i] ?? []])),
      cells: Object.fromEntries(players.map((p, i) => [p, cells[i] ?? 2])),
    };
  }

  do(player: string, answer: Answer): this {
    const result = this.try(player, answer);
    if (!result.ok) throw new Error(`${player} ${answer.type}: ${result.error.message}`);
    this.state = result.state;
    return this;
  }

  try(player: string, answer: Answer) {
    const intent = { ...answer, step: this.state.asked } as MutinyIntent;
    return mutiny.apply(this.state, player, intent);
  }

  /** Everyone who is still asked lets it pass. */
  pass(...players: string[]): this {
    const { step } = this.state;
    const all = 'waiting' in step ? step.waiting : [];
    for (const p of players.length > 0 ? players : all) this.do(p, { type: 'pass' });
    return this;
  }

  /** `'q -s'`, as `Given` has it. */
  hand(player: string): string {
    return (this.state.hands[player] ?? [])
      .map(({ who, lost }) => {
        const [letter = '?'] =
          Object.entries(NAMES).find(([, name]) => name === who) ?? [];
        return `${lost ? '-' : ''}${letter}`;
      })
      .join(' ');
  }

  get asking() {
    return [this.state.step.kind, ...mutiny.activePlayers(this.state)].join(' ');
  }

  get last() {
    return this.state.happened.at(-1);
  }
}
