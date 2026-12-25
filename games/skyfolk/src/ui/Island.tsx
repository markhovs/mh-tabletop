import { useReducedMotionSafe } from '@mh-tabletop/ui';
import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

import { sideOf } from '../content/people';
import { type NameOf, things } from '../content/words';
import { longestRoute } from '../island';
import { PACE } from '../pace';
import type { SkyfolkView } from '../types';
import s from './island.module.css';
import { usePlaying } from './Playing';
import { hear } from './sound/play';
import { placeName } from './turns';
import type { Frame } from './world/eye';
import type { Choice, Standing, World } from './world/world';

/** How far from a place a tap still means it, in px, and how far a finger may slip. */
const REACH = { tap: 38, mouse: 30, slip: 9 };

type State = 'loading' | 'ready' | 'missing' | 'lost';

/** The island itself, and the places on it that you may choose from. */
export function Island({
  view,
  nameOf,
  frame,
  choice,
  chosen,
  onChoose,
  onConfirm,
}: {
  view: SkyfolkView;
  nameOf: NameOf;
  frame: Frame;
  choice: Choice | null;
  chosen: number | null;
  onChoose(at: number | null): void;
  onConfirm(at: number): void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const calm = useReducedMotionSafe();
  const { world, setWorld } = usePlaying(view);
  const [state, setState] = useState<State>('loading');
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` asks for a new one
  useEffect(() => {
    let gone = false;
    let made: World | null = null;
    // A canvas that lost its picture never gets it back, so every world has its own.
    const canvas = document.createElement('canvas');
    setState('loading');
    void Promise.all([
      import('./world/world'),
      document.fonts.load("700 98px 'Alegreya'").catch(() => []),
    ])
      .then(([{ World, drawing }]) => {
        if (gone) return;
        const how = drawing();
        if (how === null) {
          setState('missing');
          return;
        }
        host.current?.append(canvas);
        made = new World(canvas, {
          calm,
          slow: how === 'slow',
          onLost: () => setState('lost'),
        });
        setWorld(made);
      })
      .catch((error: unknown) => {
        if (gone) return;
        setState('lost');
        throw error;
      });
    return () => {
      gone = true;
      setWorld(null);
      made?.dispose();
      canvas.remove();
    };
  }, [calm, setWorld, attempt]);

  useWorld(world, view, frame, choice, chosen, () => setState('ready'));

  const press = usePress(world, choice, chosen, onChoose, onConfirm);
  return (
    <div className={s.island}>
      <div ref={host} {...press} className={s.view} />
      {choice === null || world === null ? null : (
        <Places
          key={choice.what}
          world={world}
          choice={choice}
          chosen={chosen}
          nameAt={(at) => placeName(view, choice.what, at, nameOf)}
          onChoose={onChoose}
          onConfirm={onConfirm}
        />
      )}
      {state === 'ready' ? null : (
        <div role="status" className={s.word}>
          <p>{things[state]}</p>
          {state === 'lost' ? (
            <button
              type="button"
              className={s.retry}
              onClick={() => setAttempt(attempt + 1)}
            >
              {things.retry}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** Keeps the world as the table looks now. */
function useWorld(
  world: World | null,
  view: SkyfolkView,
  frame: Frame,
  choice: Choice | null,
  chosen: number | null,
  onReady: () => void,
) {
  const { now, plan } = usePlaying(view);
  // Every view brings the same things in new objects: only what changed is passed on.
  const key = {
    board: JSON.stringify(now.board),
    pieces: JSON.stringify([now.homes, now.bridges]),
    choice: JSON.stringify(choice),
    frame: JSON.stringify(frame),
  };
  const latest = useRef({ now, choice, frame, onReady, players: view.players });
  latest.current = { now, choice, frame, onReady, players: view.players };
  /** The world whose first island is there: only then does anything move. */
  const shown = useRef<World | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: by what is in it
  useEffect(() => {
    if (world === null || frame.width === 0) return;
    world.resize(latest.current.frame);
  }, [world, key.frame]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: by what is in it
  useEffect(() => {
    if (world === null) return;
    world.lay(latest.current.now.board);
    world.storm(latest.current.now.storm, 0);
  }, [world, key.board]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: by what is in it
  useEffect(() => {
    if (world === null) return;
    const { now, players } = latest.current;
    const pieces: Standing[] = [
      ...Object.entries(now.homes).map(([at, { by, windmill }]) => ({
        what: windmill ? ('windmill' as const) : ('cottage' as const),
        at: Number(at),
        side: sideOf(players, by),
      })),
      ...Object.entries(now.bridges).map(([at, by]) => ({
        what: 'bridge' as const,
        at: Number(at),
        side: sideOf(players, by),
      })),
    ];
    world.stand(pieces, shown.current === world);
  }, [world, key.pieces]);
  useEffect(() => {
    world?.storm(now.storm, shown.current === world ? PACE.storm : 0);
  }, [world, now.storm]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: by what is in it
  useEffect(() => {
    world?.offer(latest.current.choice);
  }, [world, key.choice]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another choice begins without one
  useEffect(() => {
    world?.choose(chosen);
  }, [world, key.choice, chosen]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: by what is in it
  useEffect(() => {
    world?.route(plan.route === null ? [] : longestRoute(latest.current.now, plan.route));
  }, [world, plan.route, key.pieces]);
  const { above } = plan;
  useEffect(() => {
    if (world !== null && world.above !== above) world.above = above;
  }, [world, above]);
  useEffect(() => {
    if (world === null) return;
    world.start();
    const { homes, bridges } = latest.current.now;
    if (Object.keys(homes).length + Object.keys(bridges).length === 0) world.open();
    shown.current = world;
    latest.current.onReady();
  }, [world]);
}

/** Taps on the island: the first shows what a place is good for, the second takes it. */
function usePress(
  world: World | null,
  choice: Choice | null,
  chosen: number | null,
  onChoose: (at: number | null) => void,
  onConfirm: (at: number) => void,
) {
  const down = useRef<{ x: number; y: number } | null>(null);
  const fingers = useRef(0);
  /** Whether the place was tapped, so a mouse that passes by doesn't change it. */
  const fixed = useRef(false);
  const find = (event: PointerEvent<HTMLElement>, reach: number) => {
    const box = event.currentTarget.getBoundingClientRect();
    return (
      world?.nearest(event.clientX - box.left, event.clientY - box.top, reach) ?? null
    );
  };
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      // A first finger or a mouse starts anew, even if the last one never came up here.
      fingers.current = event.isPrimary ? 1 : fingers.current + 1;
      down.current =
        fingers.current === 1 && event.button === 0
          ? { x: event.clientX, y: event.clientY }
          : null;
    },
    onPointerCancel() {
      fingers.current = Math.max(0, fingers.current - 1);
      down.current = null;
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      fingers.current = Math.max(0, fingers.current - 1);
      const from = down.current;
      down.current = null;
      if (
        choice === null ||
        from === null ||
        Math.hypot(event.clientX - from.x, event.clientY - from.y) > REACH.slip
      )
        return;
      const at = find(event, REACH.tap);
      if (
        at !== null &&
        at === chosen &&
        (event.pointerType !== 'mouse' || fixed.current)
      ) {
        fixed.current = false;
        onConfirm(at);
        return;
      }
      fixed.current = at !== null;
      if (at !== null) hear('tap');
      onChoose(at);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (choice === null || event.pointerType !== 'mouse' || event.buttons !== 0) return;
      if (fixed.current && chosen !== null) return;
      const at = find(event, REACH.mouse);
      if (at !== chosen) onChoose(at);
    },
  };
}

/** A button for each place, for the keyboard and for screen readers. */
function Places({
  world,
  choice: { what, places },
  chosen,
  nameAt,
  onChoose,
  onConfirm,
}: {
  world: World;
  choice: Choice;
  chosen: number | null;
  nameAt(at: number): string;
  onChoose(at: number): void;
  onConfirm(at: number): void;
}) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const follow = () => {
      for (const button of list.current?.querySelectorAll('button') ?? []) {
        const [x, y] = world.screen({ what, at: Number(button.dataset.at) });
        button.style.transform = `translate(${x}px, ${y}px)`;
      }
    };
    follow();
    return world.follow(follow);
  });
  const walk = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    const all = [...(list.current?.querySelectorAll('button') ?? [])];
    const here = all.findIndex((button) => button.matches(':focus'));
    all[(here + by + all.length) % all.length]?.focus();
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
    <div
      ref={list}
      role="group"
      aria-label={things.places}
      onKeyDown={walk}
      className={s.places}
    >
      {places.map((at, i) => (
        <button
          key={at}
          type="button"
          data-at={at}
          aria-label={nameAt(at)}
          aria-pressed={at === chosen}
          // One stop for the Tab key; the arrows go on from there.
          tabIndex={at === chosen || (chosen === null && i === 0) ? 0 : -1}
          onFocus={(event) => {
            if (event.currentTarget.matches(':focus-visible')) onChoose(at);
          }}
          onClick={() => (at === chosen ? onConfirm(at) : onChoose(at))}
        />
      ))}
    </div>
  );
}
