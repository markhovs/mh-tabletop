import { Sheet, type TableProps } from '@mh-tabletop/ui';
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { ROUNDS } from '../content/setup';
import { words } from '../content/words';
import type { TempleIntent, TempleView } from '../types';
import { Board, burning } from './Board';
import { LookCard, RoleCard } from './Cards';
import { Door } from './Door';
import { Ending } from './Ending';
import { Hall } from './Hall';
import { arrange, DIRECT, sayAt } from './layout';
import { usePlaying, useReceived } from './Playing';
import { DealScene, OpenScene, RoundOverScene } from './Scene';
import scenes from './scene.module.css';
import { hear, useMood, useSoundFiles } from './sound/play';
import type { Step } from './staging';
import s from './table.module.css';
import { isYours, mustLook, opensFor } from './turns';

/** The hall, with the altar in the middle and everyone around it. */
export function Table(props: TableProps<TempleView, TempleIntent>) {
  const { view, room, you, send, pending, connected, stage, insets, layout } = props;
  const { now, step, still, receive, finish, picked, pick, direct, setDirect } =
    usePlaying(view);
  useReceived(view, receive);
  const sparks = useRef<HTMLCanvasElement>(null);
  const others = room.players.filter((id) => id !== room.you);
  const places = arrange(others.length, stage, insets);
  const large = places.door >= DIRECT;
  useLayoutEffect(() => setDirect(large), [large, setDirect]);

  // The torch that goes out in the middle of the end of a round.
  const [dark, setDark] = useState<string | null>(null);
  const lit = burning(now) - (step !== null && dark === step.id ? 1 : 0);

  // It takes a moment until your chambers are closed, whoever is already on their way.
  const [met, setMet] = useState(false);
  const [looking, setLooking] = useState<number | null>(null);
  if (still && mustLook(view) && looking !== view.round) setLooking(view.round);
  const meeting = looking === 1 && !met && mustLook(view);
  const closing = pending?.type === 'ready' || !mustLook(view);

  const wasOver = useRef(view.over !== null).current;
  const yours = still && looking === null && isYours(view);
  useSoundFiles();
  useMood(now.over === null ? lit : 0);
  useEffect(() => {
    if (yours) hear('turn');
  }, [yours]);

  const nameOf = (id: string) => room.seats.find((seat) => seat.id === id)?.name ?? '';
  const say = sayAt(line({ now, step, you, direct, nameOf, looking }), places.say, stage);
  const choosing = picked !== null && still && opensFor(view, picked) ? picked : null;
  const waiting = looking !== null;
  return (
    <div data-table className={s.table}>
      <Hall view={now} lit={lit} stage={stage} places={places} />
      {stage.width === 0 ? null : <Board view={now} lit={lit} places={places} />}
      <p data-place="say" role="status" className={s.say} style={say.style}>
        {say.text}
      </p>

      {step === null || waiting ? null : (
        <Playing
          key={step.id}
          step={step}
          title={openingTitle(step, you, nameOf)}
          stage={stage}
          sparks={sparks}
          onDark={() => setDark(step.id)}
          done={() => finish(step.id)}
        />
      )}
      {meeting && view.role !== null && view.face !== null ? (
        <RoleCard
          role={view.role}
          face={view.face}
          stage={stage}
          onSeen={() => setMet(true)}
        />
      ) : null}
      {waiting && !meeting && view.holds !== null ? (
        <LookCard
          key={looking}
          holds={view.holds}
          stage={stage}
          closing={closing}
          disabled={pending !== null || !connected}
          onReady={() => send({ type: 'ready' })}
          onShut={() => setLooking(null)}
        />
      ) : null}
      {now.over === null || step !== null ? null : (
        <Ending
          view={now}
          room={room}
          you={you}
          settled={wasOver}
          stage={stage}
          sparks={sparks}
        />
      )}
      <div aria-hidden="true">
        <canvas
          ref={sparks}
          width={stage.width}
          height={stage.height}
          className={scenes.sparks}
        />
      </div>

      <Sheet
        open={choosing !== null}
        onClose={() => pick(null)}
        title={choosing === null ? '' : words.chambersOf(nameOf(choosing))}
        side={layout === 'compact' ? 'bottom' : 'right'}
      >
        <div
          className={s.choice}
          style={{ '--count': view.doors[choosing ?? '']?.length ?? 1 } as CSSProperties}
        >
          {view.doors[choosing ?? '']?.map((found, i) => (
            <Door
              // biome-ignore lint/suspicious/noArrayIndexKey: a door is known by its place
              key={i}
              found={found}
              number={i + 1}
              onOpen={
                found === null && choosing !== null && pending === null && connected
                  ? () => {
                      send({ type: 'open', of: choosing, door: i });
                      pick(null);
                    }
                  : undefined
              }
            />
          ))}
        </div>
        <p className={s.hint}>{words.tapOne}</p>
      </Sheet>
    </div>
  );
}

function Playing({
  step: { act },
  onDark,
  ...rest
}: {
  step: Step;
  onDark(): void;
} & Pick<Parameters<typeof OpenScene>[0], 'title' | 'stage' | 'sparks' | 'done'>) {
  if (act.do === 'open') {
    return <OpenScene opening={act.opening} tense={act.tense} {...rest} />;
  }
  return act.do === 'deal' ? (
    <DealScene done={rest.done} />
  ) : (
    <RoundOverScene last={act.round === ROUNDS.length} onDark={onDark} done={rest.done} />
  );
}

/** Who opens whose chamber. */
function openingTitle({ act }: Step, you: string | null, nameOf: (id: string) => string) {
  if (act.do !== 'open') return '';
  const { by, of } = act.opening;
  if (by === you) return words.youOpen(nameOf(of));
  return of === you ? words.opensYours(nameOf(by)) : words.opens(nameOf(by), nameOf(of));
}

/** What is going on, in a line. */
function line({
  now,
  step,
  you,
  direct,
  nameOf,
  looking,
}: {
  now: TempleView;
  step: Step | null;
  you: string | null;
  direct: boolean;
  nameOf(id: string): string;
  looking: number | null;
}): string {
  if (step?.act.do === 'round-over') return words.roundOver(now.round);
  if (step?.act.do === 'deal') return words.dealt(now.round, ROUNDS[now.round - 1] ?? 0);
  if (step !== null || now.over !== null || looking !== null) return '';
  if (now.phase === 'looking') {
    const still = Object.keys(now.doors).filter(
      (id) => id !== you && !now.ready.includes(id),
    );
    return still.length === 0 ? '' : words.looking(still.map(nameOf));
  }
  if (!isYours(now)) return words.hasKey(nameOf(now.key));
  return direct ? words.yourKey : words.yourKeyFirst;
}
