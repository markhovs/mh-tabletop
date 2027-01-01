import type { TableProps } from '@mh-tabletop/ui';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { sideOf } from '../content/people';
import { buttons, type NameOf } from '../content/words';
import { none } from '../goods';
import { homesOf } from '../island';
import { lengthOf, stepKey } from '../pace';
import type { SkyfolkIntent, SkyfolkView } from '../types';
import { Banner } from './Banner';
import { Knob } from './Button';
import { CardsPanel, PickPanel } from './Cards';
import { Ending } from './Ending';
import { Flares, useFlares } from './Flares';
import { twilightAt } from './finale';
import { Island } from './Island';
import {
  ASIDE,
  bannersAt,
  islandFrame,
  knobAt,
  mapKnobAt,
  noticeAt,
  resultFrame,
  shapeOf,
  spareAt,
} from './layout';
import { Near } from './Near';
import { PersonPanel, useRouteLook } from './Person';
import { usePlaying, useReceived } from './Playing';
import { confirm, namesAt, Prompt } from './Prompt';
import { Scene } from './Scene';
import { Spare } from './Spare';
import { hear, useSoundFiles, useWind } from './sound/play';
import { pointsSeen, questionOf } from './staging';
import { isStormy } from './storm';
import { OfferPanel, TradePanel } from './Trade';
import s from './table.module.css';
import { choiceOf, isAsked, lookAt, tipFor, wonderAt } from './turns';
import { MapKnob, WondersPanel } from './Wonders';
import type { Place, Sight } from './world/world';

type Props = TableProps<SkyfolkView, SkyfolkIntent>;

/** The island in the clouds, with everyone's banners and whatever you opened over it. */
export function Table(props: Props) {
  const { view, room, you, send, pending, connected, stage, insets } = props;
  const { resultShown, showResult } = props;
  const playing = usePlaying(view);
  const { step, now, open, finish, land, plan, change, world, winner } = playing;
  useReceived(view, playing);
  const root = useRef<HTMLDivElement>(null);
  const nameOf = namesAt(props);
  const asked = open && isAsked(view);
  const busy = pending !== null || !connected;
  const choice = asked ? choiceOf(view, plan.tool, plan.from, plan.trades) : null;
  const chosen =
    choice !== null && plan.chosen !== null && choice.places.includes(plan.chosen)
      ? plan.chosen
      : null;

  useSoundFiles();
  useWind();
  useCalls(view, asked, room.turn?.seconds ?? 0);
  useFreshPlans(view, playing);
  useRouteLook(view);
  useSight(view);
  useRefusal(props, playing);
  const flares = useFlares(props);

  // Nothing is left to look up or to plan.
  useEffect(() => {
    if (winner !== null) change({ panel: null, above: false });
  }, [winner, change]);
  useEffect(() => {
    if (winner === null || !resultShown || world === null) return;
    const homes = [...homesOf(view, winner, false), ...homesOf(view, winner, true)];
    world.route([]);
    world.celebrate(sideOf(view.players, winner), homes, false);
    world.release();
  }, [winner, resultShown, world, view]);
  const { goal } = view;
  const most = Math.max(...Object.values(now.points));
  useEffect(() => {
    if (world !== null) world.twilight = twilightAt(most, goal);
  }, [world, most, goal]);

  const stormy = isStormy(step, view);
  const playingNow = step?.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a 7 wakes it by itself, until the next step
  useEffect(() => {
    if (world !== null) world.stormy = stormy;
  }, [world, stormy, playingNow]);

  const shape = shapeOf(stage);
  const frame =
    winner !== null && resultShown
      ? resultFrame(stage)
      : islandFrame(view.players.length, stage, insets);
  const [own] = bannersAt(view.players.length, stage, insets);
  return (
    <div ref={root} data-table className={s.table}>
      <Island
        view={view}
        nameOf={nameOf}
        frame={frame}
        choice={choice}
        chosen={chosen}
        onChoose={(at) => change({ chosen: at, sight: null })}
        onLook={(sight) => {
          if (sight?.what === 'wonder')
            change({
              sight: null,
              panel: { kind: 'wonders', first: wonderAt(now, sight.at) },
            });
          else change({ sight });
        }}
        onConfirm={(at) => {
          if (choice !== null && (choice.picks || !busy))
            confirm(view, choice, at, send, change);
        }}
        flares={flares}
      />
      {stage.width === 0 ? null : (
        <>
          {winner === null ? <Flares {...props} /> : null}
          {you === null || own === undefined ? null : (
            <div
              className={s.own}
              style={{ left: own.x, top: own.y, width: own.width, height: own.height }}
            >
              <Banner seatId={you} name="You" {...{ view, send, pending, connected }} />
            </div>
          )}
          {winner !== null ? null : (
            <Knob
              aria-label={buttons.above}
              aria-pressed={plan.above}
              className={s.above}
              style={knobAt(view.players.length, stage, insets)}
              onClick={() => change({ above: !plan.above })}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M2 12c5-8 15-8 20 0-5 8-15 8-20 0z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </Knob>
          )}
          {winner !== null ? null : (
            <>
              <Spare view={view} place={spareAt(view.players.length, stage, insets)} />
              <MapKnob view={view} {...mapKnobAt(view.players.length, stage, insets)} />
            </>
          )}
          {winner === null && (shape === 'short' || you === null) ? (
            <div
              className={s.words}
              style={
                shape === 'short'
                  ? { right: 8, bottom: insets.bottom + 2, width: ASIDE - 12 }
                  : { left: 8, right: 8, bottom: insets.bottom + 6 }
              }
            >
              <Prompt {...props} aside={shape === 'short'} />
            </div>
          ) : null}
          {choice !== null && chosen !== null && shape === 'large' ? (
            <Tip
              {...{ view, stage, insets }}
              place={{ what: choice.what, at: chosen }}
              words={tipFor(view, choice, chosen, nameOf)}
            />
          ) : null}
          {plan.sight !== null && chosen === null && shape === 'large' ? (
            <SightTip {...{ view, stage, insets, nameOf }} sight={plan.sight} />
          ) : null}
          <Panels {...props} asked={asked} open={open} />
          {view.step.kind === 'over' ? null : (
            <Near
              points={Object.fromEntries(
                view.players.map((id) => [id, pointsSeen(now, id, view.you)]),
              )}
              {...{ you, nameOf, goal }}
              place={noticeAt(view.players.length, stage, insets)}
            />
          )}
          {winner !== null && !resultShown ? (
            <Ending {...{ view, winner, room, you, insets, world }} onEnd={showResult} />
          ) : null}
        </>
      )}
      {step === null ? null : (
        <Scene
          key={step.id}
          stage={root}
          lasts={lengthOf(step.what)}
          land={(parts) => land(step.id, parts)}
          finish={() => finish(step.id)}
          {...{ step, view, now, world, nameOf, change }}
        />
      )}
    </div>
  );
}

/** The panel you opened, or what someone asks you. */
function Panels(props: Props & { asked: boolean; open: boolean }) {
  const { view, you, asked, open } = props;
  const { plan } = usePlaying(view);
  const { panel } = plan;
  // Whoever watches may still look at the players.
  const person =
    panel?.kind === 'person' ? (
      <PersonPanel key={panel.id} {...props} id={panel.id} />
    ) : panel?.kind === 'wonders' ? (
      <WondersPanel {...props} first={panel.first} />
    ) : null;
  if (you === null) return person;
  const { offer, answers } = view.talk;
  const others = open && view.step.kind === 'act' && !asked && !view.second;
  if (others && offer !== null && answers[you] === undefined)
    return <OfferPanel key={offer.id} {...props} idea={false} />;
  switch (panel?.kind) {
    case 'trade':
      if (asked && view.step.kind === 'act')
        return <TradePanel key={panel.want.join()} {...props} want={panel.want} />;
      return others ? <OfferPanel key="idea" {...props} idea /> : null;
    case 'cards':
      return <CardsPanel {...props} />;
    case 'pick':
      return asked ? <PickPanel {...props} card={panel.card} /> : null;
    default:
      return person;
  }
}

/** About something on the map that was tapped. */
function SightTip({
  sight,
  nameOf,
  ...props
}: Pick<Props, 'view' | 'stage' | 'insets'> & { sight: Sight; nameOf: NameOf }) {
  const { now } = usePlaying(props.view);
  const words = lookAt({ ...now, you: props.view.you }, sight, nameOf);
  return words === null ? null : <Tip {...props} place={sight} words={words} />;
}

/** How far under the middle of something its words begin, where they can't be above it. */
const UNDER = { place: 74, village: 40 };

/** Above a place you chose: what it is good for. */
function Tip({
  place: { what, at },
  words: { title, text },
  view,
  stage,
  insets,
}: Pick<Props, 'view' | 'stage' | 'insets'> & {
  place: Place;
  words: { title: string; text: string };
}) {
  const { world } = usePlaying(view);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (world === null) return;
    const follow = () => {
      const tip = box.current;
      if (tip === null) return;
      const [x, y] = world.screen({ what, at }, true);
      const half = tip.offsetWidth / 2 + 8;
      const left = Math.max(half, Math.min(stage.width - half, x));
      // Under the place where there is no room above it, and never over the kites of a village.
      const above = y - 12 - tip.offsetHeight;
      const top =
        what === 'village'
          ? y + UNDER.village
          : above < insets.top
            ? y + UNDER.place
            : above;
      // On whole pixels, or the seams of the sign can be seen.
      tip.style.transform = `translate(${Math.round(left - tip.offsetWidth / 2)}px, ${Math.round(top)}px)`;
    };
    follow();
    return world.follow(follow);
  });
  return (
    <div ref={box} data-place="tip" className={s.tip}>
      <b>{title}</b>
      {text}
    </div>
  );
}

/** How long someone reads about what they tapped, in ms. */
const READ = 6_000;

function useSight(view: SkyfolkView) {
  const { plan, change } = usePlaying(view);
  const { sight } = plan;
  useEffect(() => {
    if (sight === null) return;
    const timer = setTimeout(() => change({ sight: null }), READ);
    return () => clearTimeout(timer);
  }, [sight, change]);
}

/** Whatever you were about to do, the table has moved on. */
function useFreshPlans(
  view: SkyfolkView,
  { change, plan }: Pick<ReturnType<typeof usePlaying>, 'change' | 'plan'>,
) {
  const question = questionOf(view);
  const kind = useRef(plan.panel?.kind);
  kind.current = plan.panel?.kind;
  // biome-ignore lint/correctness/useExhaustiveDependencies: with every new question
  useEffect(() => {
    const stays = ['person', 'cards', 'wonders'].includes(kind.current ?? '');
    change({
      tool: null,
      from: null,
      chosen: null,
      giving: none(),
      note: null,
      trades: undefined,
      victim: null,
      ...(stays ? {} : { panel: null }),
    });
  }, [question, change]);
}

/** A move that was refused leaves nothing half done. */
function useRefusal(
  { refusal }: Props,
  { change }: Pick<ReturnType<typeof usePlaying>, 'change'>,
) {
  useEffect(() => {
    if (refusal === null) return;
    hear('no');
    change({ tool: null, from: null, chosen: null, giving: none() });
  }, [refusal, change]);
}

/** How many of the last seconds are heard. */
const LAST_SECONDS = 5;

/** Bells when something is asked of you, and ticks when little time is left. */
function useCalls(view: SkyfolkView, asked: boolean, seconds: number) {
  const { step, talk, you, turn } = view;
  const question = stepKey(view);
  const calls =
    asked &&
    ['board', 'first', 'harbour', 'cottage', 'roll', 'discard', 'golden'].includes(
      step.kind,
    );
  useEffect(() => {
    if (calls) hear('turn');
  }, [calls]);
  // The second of a pair has no dice to begin with: it rings once, as they can build.
  const builds = view.second && turn === you;
  const rung = useRef(false);
  useEffect(() => {
    if (!builds) rung.current = false;
    else if (asked && !rung.current) {
      rung.current = true;
      hear('turn');
    }
  }, [builds, asked]);

  const offer = you === null || turn === you ? null : (talk.offer?.id ?? null);
  useEffect(() => {
    if (offer !== null) hear('offer');
  }, [offer]);
  const replies =
    turn === you
      ? Object.values(talk.answers)
          .map(({ kind }) => kind)
          .join()
      : '';
  useEffect(() => {
    if (replies !== '') hear(replies.endsWith('no') ? 'no' : 'offer');
  }, [replies]);

  // Only who saw the question come knows how long ago that was.
  const first = useRef(question);
  const came = useRef({ question, at: 0 });
  if (came.current.question !== question)
    came.current = { question, at: performance.now() };
  useEffect(() => {
    if (!asked || seconds === 0 || question === first.current) return;
    const left = came.current.at + seconds * 1000 - performance.now();
    const timers = Array.from({ length: LAST_SECONDS }, (_, i) => left - (i + 1) * 1000)
      .filter((wait) => wait > 0)
      .map((wait) => setTimeout(() => hear('clock'), wait));
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [asked, seconds, question]);
}
