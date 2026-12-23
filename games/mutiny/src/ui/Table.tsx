import type { TableProps } from '@mh-tabletop/ui';
import { useEffect, useRef, useState } from 'react';

import { hatch, holograms, podArt, portraits } from '../art';
import { asks, type Names, namesFor, says } from '../content/words';
import { CHARACTERS, type MutinyIntent, type MutinyView } from '../types';
import { type Answer, Ask, type AskProps, questionFor } from './Ask';
import { Bridge } from './Bridge';
import { Choose } from './Choose';
import { cx } from './cx';
import { Ending } from './Ending';
import { Holograms } from './Holograms';
import { arrange, ownCard, spotOf } from './layout';
import { usePlaying, useReceived } from './Playing';
import { Scene } from './Scene';
import { Slip } from './Slip';
import scenes from './scene.module.css';
import { hear, useHum, useSoundFiles } from './sound/play';
import s from './table.module.css';
import { isAsked, startsWithLess } from './turns';

/** The slip's button on a phone, where cards to choose from take the place above it. */
const BELOW = { x: 8, button: 14, panel: 66, top: 12 };

/** The bridge of the station, with everyone around the table. */
export function Table(props: TableProps<MutinyView, MutinyIntent>) {
  const { view, room, you, send, pending, connected, stage, insets } = props;
  const playing = usePlaying(view);
  const { now, step, open, finish, land, aim, setAim } = playing;
  useReceived(view, playing);
  const world = useRef<HTMLDivElement>(null);
  // In turn order from the player after you, as the frame seats them.
  const at = room.players.indexOf(you ?? '');
  const others = [
    ...room.players.slice(at + 1),
    ...room.players.slice(0, Math.max(0, at)),
  ];
  const places = arrange(others.length, stage, insets);
  const card = ownCard(stage);
  const nameOf = (id: string) => room.seats.find((seat) => seat.id === id)?.name ?? '';
  const names = namesFor(you, nameOf);

  const wasOver = useRef(view.question.kind === 'over').current;
  const isOver = view.question.kind === 'over';
  const asked = open && isAsked(view);
  const answered = pending !== null || !connected;
  useSoundFiles();
  useHum();
  usePictures();
  useCalls(view, asked, room.turn?.seconds ?? 0);

  // Whatever you were about to do, the table has moved on.
  const late = aim !== null && !(asked && view.question.kind === 'act');
  useEffect(() => {
    if (late) setAim(null);
  }, [late, setAim]);

  const [told, setTold] = useState({ step: -1, text: '', aloud: false });
  const asking: AskProps = {
    view,
    names,
    nameOf,
    aim: late ? null : aim,
    told: now.claims.some(({ does }) => does !== null),
    setAim,
    busy: answered,
    answer: (answer: Answer) => send({ ...answer, step: view.asked } as MutinyIntent),
  };
  // Cards to choose from take the whole table.
  const choosing =
    asked && (view.question.kind === 'exchange' || view.question.kind === 'pick');
  const heard = step !== null && told.step === step.id ? told : null;
  const line =
    step !== null
      ? (heard?.text ?? '')
      : asked
        ? questionFor(asking)
        : waitingFor(view, names, nameOf);
  // What is asked, or written on a hologram, is there to be read already.
  const quiet = asked || (heard?.aloud ?? false);

  return (
    <div data-table className={s.table}>
      {stage.width === 0 ? null : (
        <>
          <Bridge ref={world} places={places} card={card} dim={now.claims.length > 0} />
          <Holograms
            claims={now.claims}
            step={step}
            places={places}
            names={names}
            you={you}
          />
        </>
      )}
      <p
        role="status"
        data-place={quiet || line === '' ? undefined : 'say'}
        className={cx(s.say, quiet && 'sr-only')}
        style={{
          bottom: insets.bottom + 10,
          left: places.ask.x,
          maxWidth: places.ask.width,
        }}
      >
        {line}
      </p>

      {asked && !choosing ? <Ask key={view.asked} places={places} {...asking} /> : null}
      {choosing ? <Chooser key={view.asked} {...asking} stage={stage} /> : null}
      {step === null ? null : (
        <div className={scenes.scene}>
          <Scene
            key={step.id}
            what={step.what}
            places={places}
            stage={stage}
            card={card}
            names={names}
            spot={(id) => spotOf(places, others, id)}
            world={world}
            say={(text, aloud = false) => setTold({ step: step.id, text, aloud })}
            land={(part) => land(step.id, part)}
            done={() => finish(step.id)}
          />
        </div>
      )}
      {isOver && open && !wasOver ? <Ending view={view} room={room} you={you} /> : null}
      {isOver && open ? null : (
        <Slip {...(choosing && places.shape === 'slim' ? BELOW : places.slip)} />
      )}
    </div>
  );
}

function Chooser({
  view,
  busy,
  answer,
  stage,
}: AskProps & Pick<TableProps<MutinyView, MutinyIntent>, 'stage'>) {
  const shared = { stage, busy };
  if (view.question.kind === 'pick') {
    return (
      <Choose
        title={asks.pick}
        note={asks.pickNote}
        cards={CHARACTERS}
        keep={1}
        button={asks.pickIt}
        onChoose={([i = 0]) => {
          const who = CHARACTERS[i];
          if (who !== undefined) answer({ type: 'pick', who });
        }}
        {...shared}
      />
    );
  }
  const own = view.hand?.filter(({ lost }) => !lost).map(({ who }) => who) ?? [];
  return (
    <Choose
      title={asks.exchange}
      note={asks.keep(own.length)}
      cards={[...own, ...(view.drawn ?? [])]}
      keep={own.length}
      button={asks.keepIt}
      onChoose={(cards) => answer({ type: 'keep', cards })}
      {...shared}
    />
  );
}

/** Whom the table waits for, in a line. */
function waitingFor(
  view: MutinyView,
  names: Names,
  nameOf: (id: string) => string,
): string {
  const { question, turn, you } = view;
  switch (question.kind) {
    case 'over':
      return '';
    case 'act':
      return startsWithLess(view) ? says.starts(nameOf(turn)) : says.turn(nameOf(turn));
    case 'exchange':
      return says.choosesCrew(nameOf(turn));
    case 'prove':
      return says.mustShow(nameOf(question.of), question.who);
    case 'lose':
      return says.choosesLoss(nameOf(question.of));
    default:
      return says.waiting(question.waiting.filter((id) => id !== you).map(names.whom));
  }
}

/** How many of the last seconds are heard. */
const LAST_SECONDS = 5;

/** A bell when something is asked of you, and ticks when little time is left. */
function useCalls(
  { asked: number, question }: MutinyView,
  asked: boolean,
  seconds: number,
) {
  const { kind } = question;
  useEffect(() => {
    if (asked) hear(kind === 'act' ? 'turn' : 'asked');
  }, [asked, kind]);

  // Only who saw the question come knows how long ago that was.
  const first = useRef(number);
  const came = useRef({ number, at: 0 });
  if (came.current.number !== number) came.current = { number, at: performance.now() };
  useEffect(() => {
    if (!asked || seconds === 0 || number === first.current) return;
    const left = came.current.at + seconds * 1000 - performance.now();
    const timers = Array.from({ length: LAST_SECONDS }, (_, i) => left - (i + 1) * 1000)
      .filter((wait) => wait > 0)
      .map((wait) => setTimeout(() => hear('clock'), wait));
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [asked, seconds, number]);
}

/** What appears in the middle of a game is fetched before it does. */
function usePictures() {
  useEffect(() => {
    const pictures = [
      ...Object.values(portraits),
      ...Object.values(holograms),
      ...Object.values(hatch),
      podArt,
    ].map((url) => {
      const picture = new Image();
      picture.fetchPriority = 'low';
      picture.src = url;
      return picture;
    });
    return () => {
      for (const picture of pictures) picture.src = '';
    };
  }, []);
}
