import {
  type ApplyResult,
  createRng,
  type PlayerId,
  type Rng,
} from '@mh-tabletop/platform';

import { CELLS, RULES, TOO_MANY } from './content/acts';
import { legalIntents } from './legal';
import { crewOf, isIn, openTo, othersThan } from './state';
import type {
  Card,
  Character,
  Happening,
  Loss,
  MutinyIntent,
  MutinyState,
  Play,
  Step,
  Then,
} from './types';

const fail = (code: string, message: string): ApplyResult<MutinyState> => ({
  ok: false,
  error: { code, message },
});

const same = (a: MutinyIntent, b: MutinyIntent) =>
  JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/** One move, made on a copy of the game: each step says what is asked next. */
class Move {
  readonly s: MutinyState;
  /** How many had happened before it. */
  readonly #before: number;
  /** One for the whole move, as cards can be drawn twice in it. */
  readonly #rng: Rng;

  constructor(before: MutinyState) {
    this.#before = before.happened.length;
    this.#rng = createRng(`${before.seed}:move-${before.moves + 1}`);
    this.s = {
      ...before,
      hands: Object.fromEntries(
        Object.entries(before.hands).map(([p, hand]) => [p, hand.map((c) => ({ ...c }))]),
      ),
      cells: { ...before.cells },
      deck: [...before.deck],
      picks: { ...before.picks },
      play: before.play && {
        ...before.play,
        blocks: before.play.blocks.map((block) => ({ ...block })),
      },
      happened: [...before.happened],
      moves: before.moves + 1,
    };
  }

  get play(): Play {
    if (this.s.play === null) throw new Error('nothing is being done');
    return this.s.play;
  }

  say(happening: Happening) {
    this.s.happened.push(happening);
  }

  ask(step: Step) {
    this.s.step = step;
    this.s.asked += 1;
    this.s.before = this.#before;
  }

  /** `player` has answered; the others go on thinking. True once nobody is left. */
  answered(player: PlayerId): boolean {
    const { step } = this.s;
    if (!('waiting' in step)) return true;
    const waiting = step.waiting.filter((p) => p !== player);
    this.s.step = { ...step, waiting };
    return waiting.length === 0;
  }

  take(p: PlayerId, cells: number) {
    this.s.cells[p] = (this.s.cells[p] ?? 0) + cells;
  }

  /** `count` cards at random: the deck is mixed whenever cards go back into it. */
  draw(count: number): Character[] {
    const mixed = this.#rng.shuffle(this.s.deck);
    this.s.deck = mixed.slice(count);
    return mixed.slice(0, count);
  }

  act(by: PlayerId, intent: Extract<MutinyIntent, { type: 'act' }>) {
    const { act } = intent;
    const at = intent.at ?? null;
    const { cost, who } = RULES[act];
    this.take(by, -cost);
    this.s.play = { act, by, at, blocks: [] };
    this.say({ type: 'act', by, act, at, paid: cost });
    if (who === null) this.stands();
    else this.ask({ kind: 'claim', waiting: othersThan(this.s, by) });
  }

  /** Nobody doubts it, or not anymore: may someone stop it? */
  stands() {
    const { act, by, at } = this.play;
    const waiting = at === null ? othersThan(this.s, by) : [at];
    if (RULES[act].stoppedBy.length > 0 && waiting.every((p) => isIn(this.s, p)))
      this.ask({ kind: 'block', waiting });
    else this.happens();
  }

  /** Everyone has said whether they stop it: is one of those claims doubted? */
  blocks() {
    const { play, s } = this;
    play.blocks = play.blocks.filter(({ by }) => isIn(s, by));
    const waiting = [play.by, ...othersThan(s, play.by)].filter(
      (p) => isIn(s, p) && openTo(play, p).length > 0,
    );
    if (waiting.length > 0) this.ask({ kind: 'doubt', waiting });
    else if (play.blocks.length > 0) this.blocked();
    else this.happens();
  }

  blocked() {
    const { act, by, at } = this.play;
    this.say({ type: 'blocked', act, by, at });
    this.end();
  }

  happens() {
    const { act, by, at } = this.play;
    if (act === 'exchange') {
      this.say({ type: 'draw', by });
      this.ask({ kind: 'exchange', drawn: this.draw(2) });
      return;
    }
    if (act === 'income' || act === 'supply' || act === 'tax') {
      this.take(by, CELLS[act]);
      this.say({ type: 'gain', to: by, cells: CELLS[act] });
      this.end();
      return;
    }
    // Whoever it was done to may have left over a challenge.
    if (at === null || !isIn(this.s, at)) {
      this.end();
      return;
    }
    if (act === 'steal') {
      const cells = Math.min(CELLS.steal, this.s.cells[at] ?? 0);
      this.take(at, -cells);
      this.take(by, cells);
      this.say({ type: 'stolen', by, from: at, cells });
      this.end();
      return;
    }
    this.loses(at, act, 'end');
  }

  challenge(by: PlayerId, of: PlayerId) {
    const block = this.s.step.kind === 'doubt';
    const who = block
      ? this.play.blocks.find((b) => b.by === of)?.who
      : RULES[this.play.act].who;
    if (who == null) throw new Error(`${of} claims nobody`);
    this.say({ type: 'challenge', by, of, who });
    this.ask({ kind: 'prove', of, by, who, block });
  }

  show(yes: boolean) {
    const { step } = this.s;
    if (step.kind !== 'prove') return;
    const { of, by, who, block } = step;
    this.say({ type: 'proof', of, who, shown: yes });
    if (yes) {
      const card = crewOf(this.s, of).find((c) => c.who === who);
      if (card !== undefined) {
        this.s.deck.push(who);
        card.who = this.draw(1)[0] ?? who;
      }
      for (const b of this.play.blocks) if (b.by === of) b.proved = true;
      this.loses(by, 'challenge', block ? 'blocks' : 'stands');
      return;
    }
    if (block) {
      this.play.blocks = this.play.blocks.filter((b) => b.by !== of);
      this.loses(of, 'bluff', 'blocks');
      return;
    }
    const { cost } = RULES[this.play.act];
    if (cost > 0) {
      this.take(of, cost);
      this.say({ type: 'refund', to: of, cells: cost });
    }
    this.loses(of, 'bluff', 'end');
  }

  /** Someone turns a card over: their own choice, where there is one. */
  loses(of: PlayerId, why: Loss, then: Then) {
    const [only, another] = crewOf(this.s, of);
    if (only === undefined) this.goOn(then);
    else if (another !== undefined) this.ask({ kind: 'lose', of, why, then });
    else this.lost(of, only, why, then);
  }

  lost(of: PlayerId, card: Card, why: Loss, then: Then) {
    card.lost = true;
    this.say({ type: 'lost', of, who: card.who, why });
    if (!isIn(this.s, of)) {
      this.say({ type: 'out', who: of, cells: this.s.cells[of] ?? 0 });
      this.s.cells[of] = 0;
      const [last, ...more] = this.s.players.filter((p) => isIn(this.s, p));
      if (last !== undefined && more.length === 0) {
        this.say({ type: 'won', by: last });
        this.s.play = null;
        this.ask({ kind: 'over' });
        return;
      }
    }
    this.goOn(then);
  }

  goOn(then: Then) {
    if (then === 'stands') this.stands();
    else if (then === 'blocks') this.blocks();
    else this.end();
  }

  keep(by: PlayerId, keep: readonly number[]) {
    if (this.s.step.kind !== 'exchange') return;
    const own = crewOf(this.s, by);
    const all = [...own.map((c) => c.who), ...this.s.step.drawn];
    this.s.deck.push(...all.filter((_, i) => !keep.includes(i)));
    const kept = all.filter((_, i) => keep.includes(i));
    for (const [i, card] of own.entries()) card.who = kept[i] ?? card.who;
    this.say({ type: 'exchanged', by });
    this.end();
  }

  pick(by: PlayerId, who: Character) {
    this.s.picks[by] = who;
    if (!this.answered(by)) return;
    // In either place, so nobody can tell later which of the two was dealt.
    for (const [p, chosen] of Object.entries(this.s.picks))
      this.s.hands[p] = this.#rng.shuffle([
        ...(this.s.hands[p] ?? []),
        { who: chosen, lost: false },
      ]);
    this.s.picks = {};
    this.say({ type: 'dealt' });
    this.ask({ kind: 'act' });
  }

  end() {
    this.s.play = null;
    this.s.turn = othersThan(this.s, this.s.turn)[0] ?? this.s.turn;
    this.ask({ kind: 'act' });
  }

  make(player: PlayerId, intent: MutinyIntent) {
    switch (intent.type) {
      case 'act':
        this.act(player, intent);
        return;
      case 'pass': {
        const { kind } = this.s.step;
        if (!this.answered(player)) return;
        if (kind === 'claim') this.stands();
        else if (kind === 'block') this.blocks();
        else this.blocked();
        return;
      }
      case 'challenge':
        this.challenge(player, intent.of);
        return;
      case 'block':
        this.play.blocks.push({ by: player, who: intent.who, proved: false });
        this.say({ type: 'block', by: player, who: intent.who });
        if (this.answered(player)) this.blocks();
        return;
      case 'show':
        this.show(intent.yes);
        return;
      case 'lose': {
        const { step } = this.s;
        const card = this.s.hands[player]?.[intent.card];
        if (step.kind === 'lose' && card !== undefined)
          this.lost(player, card, step.why, step.then);
        return;
      }
      case 'keep':
        this.keep(player, intent.cards);
        return;
      case 'pick':
        this.pick(player, intent.who);
    }
  }
}

function whyNot(s: MutinyState, player: PlayerId, intent: MutinyIntent) {
  if (s.step.kind === 'over') return fail('finished', 'The game is over.');
  if (!s.players.includes(player))
    return fail('not_playing', 'You are not in this game.');
  if (intent.step !== s.asked) return fail('late', 'That was already settled.');
  if (intent.type !== 'act') return fail('not_now', 'You can’t do that now.');
  if (s.step.kind !== 'act' || s.turn !== player)
    return fail('not_your_turn', 'It is not your turn.');
  const cells = s.cells[player] ?? 0;
  if (cells >= TOO_MANY)
    return fail('too_many', `With ${TOO_MANY} cells or more, you must use the airlock.`);
  if (cells < RULES[intent.act].cost)
    return fail('too_few', 'You don’t have enough cells for that.');
  return fail('nobody', 'You can’t do that to them.');
}

export function apply(
  s: MutinyState,
  player: PlayerId,
  intent: MutinyIntent,
): ApplyResult<MutinyState> {
  // Which cards are kept doesn't depend on the order they were chosen in.
  const asked: MutinyIntent =
    intent.type === 'keep'
      ? { ...intent, cards: [...intent.cards].sort((a, b) => a - b) }
      : intent;
  if (!legalIntents(s, player).some((legal) => same(legal, asked)))
    return whyNot(s, player, intent);
  const move = new Move(s);
  move.make(player, asked);
  return { ok: true, state: move.s };
}
