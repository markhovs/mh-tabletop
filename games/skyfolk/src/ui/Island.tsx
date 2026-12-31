import { useReducedMotionSafe } from '@mh-tabletop/ui';
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

import { SIDES, sideOf } from '../content/people';
import { looks, type NameOf, things } from '../content/words';
import { longestRoute } from '../island';
import { landOf } from '../maps';
import { lengthOf, PACE } from '../pace';
import type { SkyfolkView } from '../types';
import type { Sender } from './Flares';
import { HOLD } from './flare';
import s from './island.module.css';
import { usePlaying } from './Playing';
import { hear } from './sound/play';
import { gardenName, lookAt, placeName, sightsOf } from './turns';
import type { Frame } from './world/eye';
import type { Choice, Place, Sight, Standing, World } from './world/world';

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
  onLook,
  flares,
}: {
  view: SkyfolkView;
  nameOf: NameOf;
  frame: Frame;
  choice: Choice | null;
  chosen: number | null;
  onChoose(at: number | null): void;
  onConfirm(at: number): void;
  /** Something explains itself, or nothing any more. */
  onLook(sight: Sight | null): void;
  /** Sends flares over the gardens, for whoever may. */
  flares: Sender | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const calm = useReducedMotionSafe();
  const { world, setWorld } = usePlaying(view);
  const [state, setState] = useState<State>('loading');
  const [attempt, setAttempt] = useState(0);
  /** The shape of the island: the same all through a game. */
  const land = landOf(view.board);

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
          land,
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
  }, [calm, land, setWorld, attempt]);

  useWorld(world, view, frame, choice, chosen, () => setState('ready'));

  const { press, ring } = usePress({
    ...{ world, choice, chosen, flares },
    ...{ onChoose, onConfirm, onLook },
  });
  const { you, players } = view;
  return (
    <div className={s.island}>
      <div ref={host} {...press} className={s.view} />
      {ring === null || you === null ? null : (
        <svg
          aria-hidden="true"
          viewBox="0 0 92 92"
          data-place="ring"
          className={s.ring}
          style={
            {
              left: ring[0],
              top: ring[1],
              '--side': SIDES[sideOf(players, you)].colour,
              '--lasts': `${HOLD.sends - HOLD.shows}ms`,
            } as CSSProperties
          }
        >
          <circle cx="46" cy="46" r="40" />
          <circle cx="46" cy="46" r="40" pathLength="1" />
        </svg>
      )}
      {choice === null || world === null ? null : (
        <Places
          key={`${choice.what} ${choice.picks ?? false}`}
          world={world}
          what={choice.what}
          places={choice.places}
          label={things.places}
          chosen={chosen}
          nameAt={(at) => placeName(view, choice, at, nameOf)}
          onFocus={onChoose}
          onPress={(at) => (at === chosen || choice.picks ? onConfirm(at) : onChoose(at))}
        />
      )}
      {flares === null || world === null ? null : (
        <Places
          world={world}
          what="storm"
          places={gardensOf(view)}
          label={things.gardens}
          nameAt={(at) => things.flare(gardenName(view, at))}
          onPress={flares.send}
        />
      )}
      {world === null ? null : <Sights {...{ view, world, nameOf, onLook }} />}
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

/** All that explains itself on the map, for the keyboard. */
function Sights({
  view,
  world,
  nameOf,
  onLook,
}: {
  view: SkyfolkView;
  world: World;
  nameOf: NameOf;
  onLook(sight: Sight): void;
}) {
  const { now } = usePlaying(view);
  const all = sightsOf(now);
  return (['village', 'gift', 'roost', 'fleet', 'stone', 'wonder'] as const).map(
    (what) => {
      if (all[what].length === 0) return null;
      const nameAt = (at: number) => {
        const { title, text } =
          lookAt({ ...now, you: view.you }, { what, at }, nameOf) ?? {};
        const village = now.villages?.[at];
        const name = what === 'village' && village ? looks.name(village.number) : null;
        return [name, title, text].filter(Boolean).join('. ');
      };
      return (
        <Places
          key={what}
          {...{ world, what, nameAt }}
          places={all[what]}
          label={looks.label[what]}
          onPress={(at) => onLook({ what, at })}
        />
      );
    },
  );
}

/** Where a flare may be sent from the keyboard: the gardens, and the clouds. */
const gardensOf = ({ board }: SkyfolkView) =>
  board.gardens.flatMap(({ kind }, hex) =>
    kind === 'sky' || kind === 'edge' ? [] : [hex],
  );

/** Keeps the world as the table looks now. */
function useWorld(
  world: World | null,
  view: SkyfolkView,
  frame: Frame,
  choice: Choice | null,
  chosen: number | null,
  onReady: () => void,
) {
  const { now, plan, step } = usePlaying(view);
  // Every view brings the same things in new objects: only what changed is passed on.
  const key = {
    board: JSON.stringify(now.board),
    pieces: JSON.stringify([now.homes, now.bridges, now.airships, now.stormships]),
    prizes: JSON.stringify(now.prizes ?? {}),
    gifts: JSON.stringify(now.gifts ?? {}),
    villages: JSON.stringify(now.villages ?? {}),
    raids: JSON.stringify(now.roosts ?? {}),
    wonders: JSON.stringify(now.wonders ?? {}),
    choice: JSON.stringify(choice),
    frame: JSON.stringify(frame),
  };
  const latest = useRef({ now, step, choice, frame, onReady, players: view.players });
  latest.current = { now, step, choice, frame, onReady, players: view.players };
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
      ...Object.entries(now.airships ?? {}).map(([at, by]) => ({
        what: 'airship' as const,
        at: Number(at),
        side: sideOf(players, by),
        armed: now.stormships?.includes(Number(at)) === true,
      })),
    ];
    world.stand(pieces, shown.current === world);
  }, [world, key.pieces]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: by what is in it
  useEffect(() => {
    world?.honour(latest.current.now.prizes ?? {});
  }, [world, key.prizes]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: by what is in it
  useEffect(() => {
    world?.gifts(latest.current.now.gifts ?? {});
  }, [world, key.gifts]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: by what is in it
  useEffect(() => {
    world?.villages(latest.current.now.villages ?? {});
  }, [world, key.villages]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: by what is in it
  useEffect(() => {
    const { now, players } = latest.current;
    world?.roosts(
      Object.entries(now.roosts ?? {}).map(([id, roost]) => ({
        ...roost,
        side: sideOf(players, id),
        landed: now.homes[roost.landing] !== undefined,
      })),
    );
  }, [world, key.raids, key.pieces]);
  const { prowler } = now;
  useEffect(() => {
    if (world === null || prowler === undefined) return;
    const { step } = latest.current;
    const lasts =
      step?.what.type === 'prowled' ? lengthOf(step.what) - PACE.settles : PACE.storm;
    world.prowl(prowler, shown.current === world ? lasts : 0);
  }, [world, prowler]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: by what is in it
  useEffect(() => {
    const { now, players } = latest.current;
    if (now.wonders === undefined) return;
    const built = Object.entries(now.wonders).map(([wonder, { by, level }]) => [
      wonder,
      { side: by === null ? null : sideOf(players, by), level },
    ]);
    world?.wonders(Object.fromEntries(built), shown.current === world);
  }, [world, key.wonders]);
  useEffect(() => {
    // There is none on the island alone.
    if (now.raider === undefined) return;
    world?.raider(now.raider, shown.current === world ? PACE.storm : 0);
  }, [world, now.raider]);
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

/**
 * Taps on the island: the first shows what a place is good for, the second takes
 * it. Whoever holds still on a garden, or clicks it with the right button, sends a flare.
 */
function usePress({
  world,
  choice,
  chosen,
  flares,
  onChoose,
  onConfirm,
  onLook,
}: {
  world: World | null;
  choice: Choice | null;
  chosen: number | null;
  flares: Sender | null;
  onChoose(at: number | null): void;
  onConfirm(at: number): void;
  onLook(sight: Sight | null): void;
}) {
  const down = useRef<{ x: number; y: number; garden: number | null } | null>(null);
  const fingers = useRef(0);
  /** Whether the place was tapped, so a mouse that passes by doesn't change it. */
  const fixed = useRef(false);
  /** Where someone holds still, once a flare is on its way. */
  const [ring, setRing] = useState<readonly [x: number, y: number] | null>(null);
  const holding = useRef<ReturnType<typeof setTimeout>[]>([]);
  const sender = useRef(flares);
  sender.current = flares;
  const letGo = () => {
    for (const timer of holding.current) clearTimeout(timer);
    holding.current = [];
    setRing(null);
  };
  useEffect(
    () => () => {
      for (const timer of holding.current) clearTimeout(timer);
    },
    [],
  );
  const pointOf = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top] as const;
  };
  const find = (event: PointerEvent<HTMLElement>, reach: number) =>
    world?.nearest(...pointOf(event), reach) ?? null;
  const slipped = (event: PointerEvent<HTMLElement>) =>
    down.current === null ||
    Math.hypot(event.clientX - down.current.x, event.clientY - down.current.y) >
      REACH.slip;
  const press = {
    // The right button is for flares, and turns the island.
    onContextMenu: (event: MouseEvent) => event.preventDefault(),
    onPointerDown(event: PointerEvent<HTMLElement>) {
      letGo();
      // A first finger or a mouse starts anew, even if the last one never came up here.
      fingers.current = event.isPrimary ? 1 : fingers.current + 1;
      down.current = null;
      if (fingers.current !== 1 || (event.button !== 0 && event.button !== 2)) return;
      const point = pointOf(event);
      const garden = flares?.ready() ? (world?.garden(...point) ?? null) : null;
      down.current = { x: event.clientX, y: event.clientY, garden };
      if (garden === null || event.button !== 0) return;
      holding.current = [
        setTimeout(() => setRing(point), HOLD.shows),
        setTimeout(() => {
          letGo();
          // It was no tap then.
          if (sender.current?.send(garden)) down.current = null;
        }, HOLD.sends),
      ];
    },
    onPointerCancel() {
      letGo();
      fingers.current = Math.max(0, fingers.current - 1);
      down.current = null;
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      letGo();
      fingers.current = Math.max(0, fingers.current - 1);
      const from = down.current;
      const moved = slipped(event);
      down.current = null;
      if (from === null || moved) return;
      if (event.button === 2) {
        if (from.garden !== null) flares?.send(from.garden);
        return;
      }
      const look = () => {
        const sight = world?.sight(...pointOf(event), REACH.tap) ?? null;
        if (sight !== null) hear('tap');
        onLook(sight);
      };
      if (choice === null) {
        look();
        return;
      }
      const at = find(event, REACH.tap);
      if (
        at !== null &&
        (choice.picks ||
          (at === chosen && (event.pointerType !== 'mouse' || fixed.current)))
      ) {
        fixed.current = false;
        onConfirm(at);
        return;
      }
      fixed.current = at !== null;
      if (at !== null) hear('tap');
      onChoose(at);
      if (at === null) look();
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (holding.current.length > 0 && slipped(event)) letGo();
      if (
        choice === null ||
        choice.picks ||
        event.pointerType !== 'mouse' ||
        event.buttons !== 0
      )
        return;
      if (fixed.current && chosen !== null) return;
      const at = find(event, REACH.mouse);
      if (at !== chosen) onChoose(at);
    },
  };
  return { press, ring };
}

/** A button for each place, for the keyboard and for screen readers. */
function Places({
  world,
  what,
  places,
  label,
  chosen,
  nameAt,
  onFocus,
  onPress,
}: {
  world: World;
  what: Place['what'];
  places: readonly number[];
  label: string;
  /** Left out where a press does something at once. */
  chosen?: number | null;
  nameAt(at: number): string;
  onFocus?(at: number): void;
  onPress(at: number): void;
}) {
  const list = useRef<HTMLDivElement>(null);
  /** Puts each button where its place is on the screen now. */
  const put = () => {
    for (const button of list.current?.querySelectorAll('button') ?? []) {
      const [x, y] = world.screen({ what, at: Number(button.dataset.at) });
      button.style.transform = `translate(${x}px, ${y}px)`;
    }
  };
  useEffect(() => {
    put();
    return world.follow(() => {
      // Nobody sees them but whoever goes through them with the keys.
      if (list.current?.matches(':focus-within')) put();
    });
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
      aria-label={label}
      onFocus={put}
      onKeyDown={walk}
      className={s.places}
    >
      {places.map((at, i) => (
        <button
          key={at}
          type="button"
          data-at={at}
          aria-label={nameAt(at)}
          aria-pressed={chosen === undefined ? undefined : at === chosen}
          // One stop for the Tab key; the arrows go on from there.
          tabIndex={at === chosen || (chosen == null && i === 0) ? 0 : -1}
          onFocus={(event) => {
            if (event.currentTarget.matches(':focus-visible')) onFocus?.(at);
          }}
          onClick={() => onPress(at)}
        />
      ))}
    </div>
  );
}
