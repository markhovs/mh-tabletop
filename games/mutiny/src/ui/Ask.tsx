import { type CSSProperties, useEffect, useRef, useState } from 'react';

import { RULES } from '../content/acts';
import { actions, crew } from '../content/crew';
import { asks, doing, type Names } from '../content/words';
import type { Act, MutinyIntent, MutinyView } from '../types';
import s from './ask.module.css';
import { cx } from './cx';
import type { Places } from './layout';
import { Mine, Press } from './Press';
import { CrewSymbol } from './Symbol';
import { hear } from './sound/play';
import { canDo, mustUseAirlock, startsWithLess, targetsOf, youHave } from './turns';

/** An answer, without the number of its question. */
type Unnumbered<I> = I extends unknown ? Omit<I, 'step'> : never;
export type Answer = Unnumbered<MutinyIntent>;

export interface AskProps {
  view: MutinyView;
  names: Names;
  nameOf(id: string): string;
  /** What you are about to do, while you choose to whom. */
  aim: Act | null;
  /** A hologram says already what is being done. */
  told: boolean;
  setAim(act: Act | null): void;
  /** An answer is on its way, or can't be sent. */
  busy: boolean;
  answer(answer: Answer): void;
}

/** What is asked of you, in a few words. */
export function questionFor({
  view,
  names,
  nameOf,
  aim,
  told,
}: Omit<AskProps, 'setAim' | 'busy' | 'answer'>): string {
  const { question, play } = view;
  switch (question.kind) {
    case 'act':
      if (aim !== null) return asks.target(actions[aim].name);
      if (startsWithLess(view)) return asks.start;
      return mustUseAirlock(view) ? asks.tooMany : asks.turn;
    case 'claim':
      return asks.believe(nameOf(view.turn));
    case 'block':
      return play === null || told ? asks.stop : `${doing(names, play)}. ${asks.stop}`;
    case 'doubt': {
      const [only, ...more] = openTo(view);
      return more.length > 0 ? asks.whom : asks.believe(nameOf(only?.by ?? ''));
    }
    case 'prove':
      return asks.challenged(nameOf(question.by));
    case 'lose':
      return asks.lose;
    case 'exchange':
      return asks.exchange;
    case 'pick':
      return asks.pick;
    case 'over':
      return '';
  }
}

/** The blocks that you could still challenge. */
const openTo = ({ play, you }: MutinyView) =>
  play?.blocks.filter(({ by, proved }) => !proved && by !== you) ?? [];

const ORDER: readonly Act[] = [
  'income',
  'supply',
  'tax',
  'steal',
  'exchange',
  'sabotage',
  'airlock',
];

/** How long a question is there, in ms, before it can be answered. */
const TOO_SOON = 300;

/** The question over your crew, with everything you can answer. */
export function Ask({ places: { ask, shape }, ...rest }: AskProps & { places: Places }) {
  const { view, aim } = rest;
  const question = questionFor(rest);
  const acting = view.question.kind === 'act' && aim === null;
  const section = useRef<HTMLElement>(null);
  // A press that was meant for the question before this one does nothing.
  const [isNew, setNew] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setNew(false), TOO_SOON);
    return () => clearTimeout(timer);
  }, []);
  // The keyboard was on something that is gone, so it goes on from here.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each question has its own buttons
  useEffect(() => {
    if (document.activeElement === document.body)
      section.current?.focus({ preventScroll: true });
  }, [question]);
  return (
    <section
      ref={section}
      aria-label={question}
      tabIndex={-1}
      data-place="ask"
      className={cx(s.ask, s[shape])}
      style={{
        // Your whole turn needs the middle; a question leaves room for the hologram.
        left: acting ? '50%' : ask.x,
        bottom: ask.y,
        maxWidth: acting ? 'calc(100% - 16px)' : ask.width,
      }}
    >
      <h2>{question}</h2>
      {acting ? (
        <Acts columns={ask.columns} {...rest} busy={rest.busy || isNew} />
      ) : (
        <Answers {...rest} busy={rest.busy || isNew} />
      )}
    </section>
  );
}

function Acts({
  view,
  busy,
  columns,
  setAim,
  answer,
}: AskProps & { columns: Places['ask']['columns'] }) {
  return (
    <div className={s.acts} style={{ '--columns': columns } as CSSProperties}>
      {ORDER.map((act) => {
        const { who, at } = RULES[act];
        const { name, text } = actions[act];
        return (
          <button
            key={act}
            type="button"
            disabled={busy || !canDo(view, act)}
            className={cx(s.act, act === 'airlock' && s.last)}
            style={
              who === null ? undefined : ({ '--c': crew[who].colour } as CSSProperties)
            }
            onClick={() => {
              hear('press');
              const [only, ...more] = targetsOf(view, act);
              if (at && more.length > 0) setAim(act);
              else answer({ type: 'act', act, at: only });
            }}
          >
            <b>
              {who === null ? null : <CrewSymbol who={who} />}
              {name}
              {who !== null && youHave(view, who) ? <Mine /> : null}
            </b>
            <small>{text}</small>
          </button>
        );
      })}
    </div>
  );
}

function Answers({ view, nameOf, busy, setAim, answer }: AskProps) {
  const { question, play } = view;
  const pass = (text: string) => (
    <Press disabled={busy} onClick={() => answer({ type: 'pass' })}>
      {text}
    </Press>
  );
  const challenge = (of: string, text: string, label?: string) => (
    <Press
      key={of}
      label={label}
      look="red"
      disabled={busy}
      onClick={() => answer({ type: 'challenge', of })}
    >
      {text}
    </Press>
  );
  switch (question.kind) {
    case 'act':
      return (
        <Press disabled={busy} onClick={() => setAim(null)}>
          {asks.back}
        </Press>
      );
    case 'claim':
      return (
        <div className={s.answers}>
          {challenge(view.turn, asks.challenge)}
          {pass(asks.letPass)}
        </div>
      );
    case 'block':
      return (
        <div className={s.answers}>
          {(play === null ? [] : RULES[play.act].stoppedBy).map((who) => (
            <Press
              key={who}
              who={who}
              disabled={busy}
              onClick={() => answer({ type: 'block', who })}
            >
              {asks.blockAs(who)}
              {youHave(view, who) ? <Mine /> : null}
            </Press>
          ))}
          {pass(asks.allow)}
        </div>
      );
    case 'doubt': {
      const open = openTo(view);
      return (
        <div
          className={cx(s.answers, open.length > 1 && s.several)}
          style={{ '--answers': open.length + 1 } as CSSProperties}
        >
          {open.map(({ by }) =>
            open.length === 1
              ? challenge(by, asks.challenge)
              : challenge(by, nameOf(by), asks.challengeOne(nameOf(by))),
          )}
          {pass(asks.letPass)}
        </div>
      );
    }
    case 'prove': {
      const has = youHave(view, question.who);
      return (
        <div className={s.answers}>
          {has ? (
            <Press
              who={question.who}
              disabled={busy}
              onClick={() => answer({ type: 'show', yes: true })}
            >
              {asks.show}
            </Press>
          ) : null}
          <Press disabled={busy} onClick={() => answer({ type: 'show', yes: false })}>
            {has ? asks.dontShow : asks.bluff}
          </Press>
        </div>
      );
    }
    default:
      return null;
  }
}
