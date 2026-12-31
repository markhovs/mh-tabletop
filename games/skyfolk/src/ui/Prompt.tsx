import { cx, type TableProps } from '@mh-tabletop/ui';

import { buttons, capital, type NameOf, says, things, told } from '../content/words';
import { none, total } from '../goods';
import { canRaid } from '../island';
import { stormshipsOf } from '../lines';
import type { Happening, SkyfolkIntent, SkyfolkView } from '../types';
import { backArt, diceArt } from './art';
import { Button } from './Button';
import { Die } from './Die';
import { shapeOf } from './layout';
import { useLoot } from './loot';
import { NO_PLAN, usePlaying } from './Playing';
import s from './prompt.module.css';
import { hear } from './sound/play';
import type { Shown, Step } from './staging';
import {
  afterFor,
  canSail,
  canStart,
  choiceOf,
  isAsked,
  lineFor,
  lookAt,
  mayAttack,
  otherHarbour,
  otherLink,
  type Tool,
  tipFor,
} from './turns';
import type { Choice } from './world/world';

type Props = TableProps<SkyfolkView, SkyfolkIntent>;

/** What to call everyone: you are "you". */
export const namesAt =
  ({ room, you }: Pick<Props, 'room' | 'you'>): NameOf =>
  (id) =>
    id === you ? 'you' : (room.seats.find((seat) => seat.id === id)?.name ?? 'someone');

/** What just happened, in a line or two: for you first, if it is about you. */
function newsOf(
  what: Happening,
  { you, roosts }: Pick<SkyfolkView, 'you' | 'roosts'>,
  nameOf: NameOf,
): string {
  const raided = roosts !== undefined;
  const lines = told(what, nameOf, raided);
  const yours = ['harvest', 'kites'].includes(what.type)
    ? lines.filter(({ by }) => by === you)
    : [];
  return (yours.length > 0 ? yours : lines)
    .map(({ by, text }) => capital(by === null ? text : `${nameOf(by)} ${text}`))
    .join(' ');
}

/** Whether the dice of what happens are still on their way: nobody knows yet what they show. */
const rolls = (what: Happening, now: Shown) =>
  (what.type === 'rolled' && now.dice === null) ||
  (what.type === 'threw' && now.throws?.thrown[what.by] === undefined);
/** The same for the one of an attack: once it lies, the table shows what came of it. */
const strikes = ({ what, after }: Pick<Step, 'what' | 'after'>, now: Shown) =>
  what.type === 'attacked' && now.stormships !== after.stormships;

/** What is going on and what to do about it: words on a sign, and buttons. */
export function Prompt(props: Props & { aside?: boolean }) {
  const { view, you, send, pending, connected, stage, aside = false } = props;
  const { now, step, open, plan, change } = usePlaying(view);
  const nameOf = namesAt(props);
  const asked = open && isAsked(view);
  const choice = asked ? choiceOf(view, plan.tool, plan.from, plan.trades) : null;
  const { from, victim } = useLoot(props);
  const chosen =
    choice !== null && plan.chosen !== null && choice.places.includes(plan.chosen)
      ? plan.chosen
      : null;
  const owed = asked ? owedBy(view) : 0;
  const given = total(plan.giving);
  // Beside the island there is room for the words; a phone has them here.
  const tip =
    shapeOf(stage) === 'large'
      ? null
      : choice !== null && chosen !== null
        ? tipFor(view, choice, chosen, nameOf)
        : plan.sight === null
          ? null
          : lookAt({ ...now, you }, plan.sight, nameOf);
  const attacks = asked && plan.tool === 'attack' && mayAttack(view);

  let line = '';
  let after: string | null = null;
  if (owed > 0) {
    const { step } = view;
    const words =
      step.kind !== 'golden'
        ? says.give
        : step.dice === undefined
          ? says.take
          : says.spoils;
    line = words(owed, owed - given);
  } else if (choice !== null && chosen !== null) line = againFor(choice);
  else if (step !== null)
    line = rolls(step.what, now)
      ? says.rolling
      : strikes(step, now)
        ? says.striking
        : newsOf(step.what, view, nameOf);
  else if (choice !== null && ['act', 'storm', 'board', 'moor'].includes(view.step.kind))
    line = askFor(choice);
  else if (victim !== null) line = says.what(nameOf(victim));
  else if (attacks) line = says.attack(stormshipsOf(view, view.turn).length);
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
          attacks={attacks}
          several={from.length > 1 && victim !== null}
          busy={pending !== null || !connected}
          send={send}
        />
      </div>
    </div>
  );
}

/** How many goods you give back, or take from the golden gardens. */
export const owedBy = ({ step, you }: SkyfolkView): number =>
  you !== null && (step.kind === 'discard' || step.kind === 'golden')
    ? (step.owes[you] ?? 0)
    : 0;

function askFor({ what, picks, from, good = null }: Choice): string {
  if (picks) return says.whichAirship;
  if (from !== undefined) return says.sail;
  if (what === 'storm') return says.storm;
  if (what === 'raider') return says.raider;
  return what === 'harbour' ? says.moor(good) : says.where(what);
}

/** That a second tap does what you chose. */
function againFor({ what, picks, from }: Choice): string {
  if (picks) return says.againMove;
  return from === undefined ? says.again(what) : says.againFly;
}

/** What the button says that does what you chose. */
function wordFor({ what, picks, from, first }: Choice): string {
  if (picks) return buttons.pick;
  if (what === 'storm' || what === 'raider') return buttons.send;
  if (from !== undefined) return buttons.fly;
  return first || what === 'harbour' ? buttons.place : buttons.build;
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
  attacks,
  several,
  busy,
  send,
}: Pick<Props, 'view' | 'you' | 'send'> &
  Pick<ReturnType<typeof usePlaying>, 'plan' | 'change' | 'open'> & {
    choice: ReturnType<typeof choiceOf>;
    chosen: number | null;
    owed: number;
    given: number;
    asked: boolean;
    /** You are about to attack the raiders. */
    attacks: boolean;
    /** You chose whom to take something from, and may choose someone else. */
    several: boolean;
    busy: boolean;
  }) {
  const { step, talk } = view;
  if (you === null || step.kind === 'over') return null;

  if (step.kind === 'board' && choice === null)
    return asked ? (
      <>
        {canStart(view) ? (
          <Button onClick={() => change({ tool: 'storm', chosen: null })}>
            {buttons.start}
          </Button>
        ) : null}
        {step.fixed ? null : (
          <Button disabled={busy} onClick={() => send({ type: 'again' })}>
            {buttons.again}
          </Button>
        )}
        <Button gold disabled={busy} onClick={() => send({ type: 'begin' })}>
          {buttons.begin}
        </Button>
      </>
    ) : null;

  if (several)
    return <Button onClick={() => change({ victim: null })}>{buttons.back}</Button>;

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
            send({
              type: step.kind === 'golden' ? 'pick' : 'return',
              goods: plan.giving,
            });
          }}
        >
          {step.kind === 'golden' ? buttons.take : buttons.give}
        </Button>
      </>
    );

  const pickUp = (tool: Tool) => {
    hear('tap');
    change({ tool, from: null, chosen: null, note: null });
  };
  // With a raider about, you say first which of the two you send.
  if (asked && step.kind === 'storm' && choice === null)
    return (['storm', 'raider'] as const).map((which) => (
      <Button key={which} onClick={() => pickUp(which)}>
        {buttons[which]}
      </Button>
    ));

  if (choice !== null) {
    const { what, from } = choice;
    const other = chosen === null ? otherLink(view, what) : null;
    const harbour = chosen === null ? otherHarbour(view, choice.good ?? null) : undefined;
    // What you began yourself, you can also leave.
    const optional =
      step.kind === 'act' ||
      step.kind === 'board' ||
      (step.kind === 'storm' && canRaid(view, you));
    const back = () => {
      // An airship that was picked up lies there again first.
      if (chosen === null && from !== undefined) change({ from: null });
      else if (chosen !== null && (from !== undefined || step.kind === 'storm'))
        change({ chosen: null });
      else change(optional ? { tool: null, chosen: null } : { chosen: null });
    };
    return (
      <>
        {chosen !== null || optional ? (
          <Button onClick={back}>{buttons.back}</Button>
        ) : null}
        {other === null ? null : (
          <Button onClick={() => pickUp(other)}>{buttons.other[other]}</Button>
        )}
        {harbour === undefined ? null : (
          <Button onClick={() => change({ trades: harbour })}>
            {buttons.harbour(harbour)}
          </Button>
        )}
        {chosen === null && what === 'airship' && plan.tool === what && canSail(view) ? (
          <Button onClick={() => pickUp('sail')}>{buttons.move}</Button>
        ) : null}
        {chosen === null && what === 'raider' && view.raider !== null ? (
          <Button disabled={busy} onClick={() => send({ type: 'raid', to: null })}>
            {buttons.away}
          </Button>
        ) : null}
        {chosen === null ? null : (
          <Button
            gold
            disabled={busy}
            onClick={() => confirm(view, choice, chosen, send, change)}
          >
            {wordFor(choice)}
          </Button>
        )}
      </>
    );
  }

  if (attacks)
    return (
      <>
        <Button onClick={() => change({ tool: null })}>{buttons.back}</Button>
        <Button
          gold
          disabled={busy}
          onClick={() => {
            change({ ...NO_PLAN, above: plan.above });
            send({ type: 'attack' });
          }}
        >
          {buttons.attack}
        </Button>
      </>
    );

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

/** Does what was chosen: places, builds, flies there, or sends what robs. */
export function confirm(
  { step }: SkyfolkView,
  { what, picks, from, good }: Choice,
  at: number,
  send: Props['send'],
  change: ReturnType<typeof usePlaying>['change'],
) {
  if (picks) {
    hear('tap');
    change({ from: at, chosen: null, note: null });
    return;
  }
  if (what === 'storm') send({ type: 'storm', to: at });
  else if (what === 'raider') send({ type: 'raid', to: at });
  else if (from !== undefined) send({ type: 'sail', from, to: at });
  else if (step.kind === 'moor') send({ type: 'place', at, good });
  else if (what === 'harbour' || step.kind === 'cottage') send({ type: 'place', at });
  else if (step.kind === 'bridge')
    send({ type: 'place', at, ...(what === 'airship' && { airship: true }) });
  else send({ type: 'build', what, at });
  change({ tool: null, from: null, chosen: null, note: null });
}
