import { cx, type TableProps } from '@mh-tabletop/ui';

import { buttons, capital, type NameOf, says, things, told } from '../content/words';
import { none, total } from '../goods';
import type { Happening, SkyfolkIntent, SkyfolkView } from '../types';
import { backArt, diceArt } from './art';
import { Button } from './Button';
import { Die } from './Die';
import { shapeOf } from './layout';
import { NO_PLAN, usePlaying } from './Playing';
import s from './prompt.module.css';
import type { Shown } from './staging';
import { afterFor, choiceOf, isAsked, lineFor, tipFor } from './turns';

type Props = TableProps<SkyfolkView, SkyfolkIntent>;

/** What to call everyone: you are "you". */
export const namesAt =
  ({ room, you }: Pick<Props, 'room' | 'you'>): NameOf =>
  (id) =>
    id === you ? 'you' : (room.seats.find((seat) => seat.id === id)?.name ?? 'someone');

/** What just happened, in a line or two: for you first, if it is about you. */
function newsOf(what: Happening, you: string | null, nameOf: NameOf): string {
  const lines = told(what, nameOf);
  const yours = what.type === 'harvest' ? lines.filter(({ by }) => by === you) : [];
  return (yours.length > 0 ? yours : lines)
    .map(({ by, text }) => capital(by === null ? text : `${nameOf(by)} ${text}`))
    .join(' ');
}

/** Whether the dice of what happens are still on their way: nobody knows yet what they show. */
const rolls = (what: Happening, now: Shown) =>
  (what.type === 'rolled' && now.dice === null) ||
  (what.type === 'threw' && now.throws?.thrown[what.by] === undefined);

/** What is going on and what to do about it: words on a sign, and buttons. */
export function Prompt(props: Props & { aside?: boolean }) {
  const { view, you, send, pending, connected, stage, aside = false } = props;
  const { now, step, open, plan, change } = usePlaying(view);
  const nameOf = namesAt(props);
  const asked = open && isAsked(view);
  const choice = asked ? choiceOf(view, plan.tool) : null;
  const chosen =
    choice !== null && plan.chosen !== null && choice.places.includes(plan.chosen)
      ? plan.chosen
      : null;
  const owed =
    asked && you !== null && view.step.kind === 'discard'
      ? (view.step.owes[you] ?? 0)
      : 0;
  const given = total(plan.giving);
  // Beside the island there is room for the words; a phone has them here.
  const tip =
    choice !== null && chosen !== null && shapeOf(stage) !== 'large'
      ? tipFor(view, choice.what, chosen, nameOf)
      : null;

  let line = '';
  let after: string | null = null;
  if (owed > 0) line = says.give(owed, owed - given);
  else if (choice !== null && chosen !== null) line = says.again(choice.what);
  else if (step !== null)
    line = rolls(step.what, now) ? says.rolling : newsOf(step.what, you, nameOf);
  else if (choice !== null && plan.tool !== null && view.step.kind === 'act')
    line = says.where(plan.tool);
  else {
    line = plan.note ?? lineFor(view, nameOf);
    after = plan.note === null ? afterFor(view, nameOf) : null;
  }

  return (
    <div className={cx(s.prompt, aside && s.aside)}>
      <div data-spot="supply" className={s.say}>
        {now.dice === null ? null : (
          <span role="img" aria-label={things.dice(...now.dice)} className={s.dice}>
            <Die value={now.dice[0]} />
            <Die value={now.dice[1]} />
          </span>
        )}
        <p role="status" data-place="say" className={cx(s.sign, line === '' && s.empty)}>
          {tip === null ? (
            <>
              {line}
              {after === null ? null : <small> {after}</small>}
            </>
          ) : (
            <>
              <b>{tip.title}</b>
              {tip.text}
            </>
          )}
        </p>
      </div>
      <div className={s.buttons}>
        <Buttons
          {...{ view, you, plan, change, choice, chosen, owed, given, asked, open }}
          busy={pending !== null || !connected}
          send={send}
        />
      </div>
    </div>
  );
}

function Buttons({
  view,
  you,
  plan,
  change,
  choice,
  chosen,
  owed,
  given,
  asked,
  open,
  busy,
  send,
}: Pick<Props, 'view' | 'you' | 'send'> &
  Pick<ReturnType<typeof usePlaying>, 'plan' | 'change' | 'open'> & {
    choice: ReturnType<typeof choiceOf>;
    chosen: number | null;
    owed: number;
    given: number;
    asked: boolean;
    busy: boolean;
  }) {
  const { step, talk } = view;
  if (you === null || step.kind === 'over') return null;

  if (step.kind === 'board')
    return asked ? (
      <>
        <Button disabled={busy} onClick={() => send({ type: 'again' })}>
          {buttons.again}
        </Button>
        <Button gold disabled={busy} onClick={() => send({ type: 'begin' })}>
          {buttons.begin}
        </Button>
      </>
    ) : null;

  if (owed > 0)
    return (
      <>
        {given > 0 ? (
          <Button onClick={() => change({ giving: none() })}>{buttons.back}</Button>
        ) : null}
        <Button
          gold
          disabled={busy || given !== owed}
          onClick={() => {
            send({ type: 'return', goods: plan.giving });
          }}
        >
          {buttons.give}
        </Button>
      </>
    );

  if (choice !== null) {
    const word =
      choice.what === 'storm'
        ? buttons.send
        : choice.first
          ? buttons.place
          : buttons.build;
    const optional = step.kind === 'act';
    return (
      <>
        {chosen !== null || optional ? (
          <Button
            onClick={() =>
              change(optional ? { tool: null, chosen: null } : { chosen: null })
            }
          >
            {buttons.back}
          </Button>
        ) : null}
        {chosen === null ? null : (
          <Button
            gold
            disabled={busy}
            onClick={() => confirm(view, choice.what, chosen, send, change)}
          >
            {word}
          </Button>
        )}
      </>
    );
  }

  const held = view.cards?.length ?? 0;
  const cards =
    held === 0 ? null : (
      <Button
        aria-label={`${buttons.cards}: ${held}`}
        aria-expanded={plan.panel?.kind === 'cards'}
        onClick={() =>
          change({ panel: plan.panel?.kind === 'cards' ? null : { kind: 'cards' } })
        }
      >
        <span className={s.cards}>
          <img src={backArt} alt="" />
          {held}
        </span>
      </Button>
    );
  const trading = plan.panel?.kind === 'trade';
  const answers =
    view.turn === you
      ? Object.values(talk.answers).filter(({ kind }) => kind !== 'no').length
      : 0;
  const trade = (word: string) => (
    <Button
      aria-expanded={trading}
      onClick={() =>
        change({ note: null, panel: trading ? null : { kind: 'trade', want: none() } })
      }
    >
      {word}
      {answers > 0 ? <span className={s.count}>{answers}</span> : null}
    </Button>
  );

  if (asked && (step.kind === 'roll' || step.kind === 'first'))
    return (
      <>
        {cards}
        <Button
          gold
          disabled={busy}
          className={s.roll}
          onClick={() => {
            change({ note: null, panel: null });
            send({ type: 'roll' });
          }}
        >
          <img src={diceArt} alt="" />
          {buttons.roll}
        </Button>
      </>
    );
  if (asked && step.kind === 'act')
    return (
      <>
        {cards}
        {trade(buttons.trade)}
        <Button
          gold
          disabled={busy}
          onClick={() => {
            change({ ...NO_PLAN, above: plan.above });
            send({ type: 'end' });
          }}
        >
          {buttons.end}
        </Button>
      </>
    );
  if (open && step.kind === 'act' && view.turn !== you && !view.second) {
    const answer = talk.answers[you];
    return (
      <>
        {cards}
        {answer === undefined || answer.kind === 'no' ? (
          trade(buttons.propose)
        ) : (
          <Button disabled={busy} onClick={() => send({ type: 'retract' })}>
            {buttons.retract}
          </Button>
        )}
      </>
    );
  }
  return cards;
}

/** Does what was chosen: places, builds or sends the storm. */
export function confirm(
  view: SkyfolkView,
  what: NonNullable<ReturnType<typeof choiceOf>>['what'],
  at: number,
  send: Props['send'],
  change: ReturnType<typeof usePlaying>['change'],
) {
  if (what === 'storm') send({ type: 'storm', to: at });
  else if (view.step.kind === 'cottage' || view.step.kind === 'bridge')
    send({ type: 'place', at });
  else send({ type: 'build', what, at });
  change({ tool: null, chosen: null, note: null });
}
