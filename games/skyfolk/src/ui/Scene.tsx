import { type Run, useScript } from '@mh-tabletop/ui';
import { type RefObject, useRef, useState } from 'react';

import { isLandmark } from '../content';
import { SIDES, sideOf } from '../content/people';
import { CARDS, capital, cardWords, type NameOf } from '../content/words';
import { ALL_GOODS, minus, none } from '../goods';
import { longestRoute } from '../island';
import { cornerOf, hexOf } from '../land';
import { PACE } from '../pace';
import type { CardKind, Good, Goods, Happening, SkyfolkView } from '../types';
import { backArt, goodArt } from './art';
import { Card } from './Card';
import cards from './card.module.css';
import type { Plan } from './Playing';
import s from './scene.module.css';
import { hear } from './sound/play';
import type { Shown, Step } from './staging';
import type { World } from './world/world';

type Point = readonly [x: number, y: number];
interface Flight {
  from: Point;
  to: Point;
  art: string;
  delay: number;
  /** It comes to you, so you hear it. */
  heard: boolean;
}

export interface SceneProps {
  step: Step;
  view: SkyfolkView;
  now: Shown;
  world: World | null;
  /** The stage, which everything here is placed on. */
  stage: RefObject<HTMLElement | null>;
  nameOf: NameOf;
  land(parts: readonly (keyof Shown)[] | null): void;
  finish(): void;
  change(plan: Partial<Plan>): void;
}

/** Where things fly from and to: the hand, the banners, the sign, the gardens. */
class Places {
  readonly #stage: HTMLElement | null;
  readonly #you: string | null;
  readonly #world: World | null;
  constructor({ stage, view, world }: SceneProps) {
    this.#stage = stage.current;
    this.#you = view.you;
    this.#world = world;
  }
  #middle(name: string): Point {
    const box = this.#stage?.getBoundingClientRect();
    if (box === undefined) return [0, 0];
    const at = document
      .querySelector(`[data-spot="${CSS.escape(name)}"]`)
      ?.getBoundingClientRect();
    return at === undefined
      ? [box.width / 2, 60]
      : [at.x + at.width / 2 - box.x, at.y + at.height / 2 - box.y];
  }
  /** Someone, or the place of a good in your own hand. */
  of(id: string, good: Good = 2): Point {
    return this.#middle(id === this.#you ? `hand-${good}` : `player-${id}`);
  }
  get supply(): Point {
    return this.#middle('supply');
  }
  garden(hex: number): Point {
    return this.#world?.screen({ what: 'storm', at: hex }, true) ?? this.supply;
  }
}

/** Between two of the same that fly together, in px and in ms. */
const APART = { x: 36, ms: 80 };
/** However many change hands, never more than this in the air for one good. */
const MOST = 5;

const swarm = (
  from: Point,
  to: Point,
  art: string,
  count: number,
  heard: boolean,
  delay = 0,
): Flight[] => {
  const n = Math.min(count, MOST);
  return Array.from({ length: n }, (_, i) => ({
    from: [from[0] + (i - (n - 1) / 2) * APART.x, from[1]] as const,
    to,
    art,
    delay: delay + i * APART.ms,
    heard,
  }));
};

interface Act {
  play(run: Run, places: Places): Flight[] | undefined;
}

/** The gardens that give on the dice of this turn. */
function giving({ now, step }: SceneProps): number[] {
  const dice = now.dice ?? (step.prior?.type === 'rolled' ? step.prior.dice : null);
  const number = dice === null ? 0 : dice[0] + dice[1];
  return now.board.gardens.flatMap((garden, hex) =>
    garden.number === number && hex !== now.storm ? [hex] : [],
  );
}

/** The sounds of these gardens, one kind after the other. */
function sing({ now }: SceneProps, hexes: readonly number[]) {
  const goods = new Set(hexes.map((hex) => now.board.gardens[hex]?.good ?? null));
  let wait = 40;
  for (const good of goods) {
    if (good === null) continue;
    hear(`garden${good}`, wait);
    wait += 450;
  }
}

function harvest(props: SceneProps, got: Record<string, Goods>, places: Places) {
  const { now, view, world } = props;
  const hexes = giving(props);
  world?.give(hexes);
  sing(props, hexes);
  // From each garden to each home; no more than really came where the supply was short.
  const left = Object.fromEntries(
    Object.entries(got).map(([id, goods]) => [id, [...goods]]),
  );
  return hexes.flatMap((hex) => {
    const good = now.board.gardens[hex]?.good ?? null;
    if (good === null) return [];
    return hexOf(hex).corners.flatMap((corner) => {
      const home = now.homes[corner];
      const due = home === undefined ? undefined : left[home.by];
      if (home === undefined || due === undefined) return [];
      const count = Math.min(home.windmill ? 2 : 1, due[good] ?? 0);
      due[good] = (due[good] ?? 0) - count;
      return swarm(
        places.garden(hex),
        places.of(home.by, good),
        goodArt(good),
        count,
        home.by === view.you,
        250,
      );
    });
  });
}

/** Goods from one place to another, each good from its own place in a hand. */
const send = (
  goods: Goods,
  from: (good: Good) => Point,
  to: (good: Good) => Point,
  heard: boolean,
) =>
  ALL_GOODS.flatMap((good) =>
    swarm(from(good), to(good), goodArt(good), goods[good], heard),
  );

/** What is seen and heard of one happening. */
function act(props: SceneProps): Act['play'] {
  const { step, view, world, land, change } = props;
  const { what, prior, after } = step;
  const { you } = view;
  const arrive = PACE.flight - 50;
  switch (what.type) {
    case 'laid':
      return () => {
        hear('card');
        land(null);
        return undefined;
      };
    case 'first':
      return () => {
        // The dice still lie there, to see that they are the highest.
        hear('prize');
        land(['turn']);
        return undefined;
      };
    case 'tied':
      return () => {
        hear('offer');
        return undefined;
      };
    case 'turn':
      return () => {
        land(null);
        return undefined;
      };
    case 'placed':
    case 'built':
      return () => {
        hear(what.what);
        land(null);
        if (what.by !== you) world?.point({ what: what.what, at: what.at });
        return undefined;
      };
    case 'goods':
      return ({ at }, places) => {
        const corner = prior?.type === 'placed' ? prior.at : null;
        const hexes =
          corner === null
            ? []
            : cornerOf(corner).hexes.filter(
                (hex) => (props.now.board.gardens[hex]?.good ?? null) !== null,
              );
        world?.give(hexes);
        sing(props, hexes);
        at(arrive, () => land(null));
        return hexes.flatMap((hex) => {
          const good = props.now.board.gardens[hex]?.good ?? 0;
          return swarm(
            places.garden(hex),
            places.of(what.to, good),
            goodArt(good),
            1,
            what.to === you,
          );
        });
      };
    case 'threw':
    case 'rolled':
      return ({ at, calm }, places) => {
        const { rolls, lies } = PACE.dice;
        hear('dice');
        const from = what.by === you ? places.supply : places.of(what.by);
        world?.roll(what.dice, from, rolls, lies);
        at(calm ? 0 : rolls, () => land(null));
        if (what.type === 'rolled' && what.dice[0] + what.dice[1] === 7)
          at(rolls + lies, () => {
            hear('seven');
            world?.strike();
          });
        return undefined;
      };
    case 'harvest':
      return ({ at }, places) => {
        at(PACE.flight + 200, () => land(null));
        return harvest(props, what.got, places);
      };
    case 'returned':
      return (_, places) => {
        const flights = send(
          what.goods,
          (good) => places.of(what.by, good),
          () => places.supply,
          false,
        );
        hear('card');
        land(null);
        return flights;
      };
    case 'storm':
      return () => {
        hear('storm');
        land(null);
        return undefined;
      };
    case 'stolen':
      return ({ at }, places) => {
        hear('steal');
        at(arrive, () => land(null));
        const good = what.good ?? undefined;
        return swarm(
          places.of(what.from, good),
          places.of(what.by, good),
          what.good === null ? backArt : goodArt(what.good),
          1,
          what.by === you,
        );
      };
    case 'bought':
      return ({ at }, places) => {
        hear('card');
        at(what.by === you ? 0 : arrive, () => land(null));
        return what.by === you
          ? undefined
          : swarm(places.supply, places.of(what.by), backArt, 1, false);
      };
    case 'played':
      return () => {
        hear('flip');
        land(null);
        return undefined;
      };
    case 'windfall':
      return ({ at }, places) => {
        at(arrive, () => land(null));
        return send(
          what.goods,
          () => places.supply,
          (good) => places.of(what.by, good),
          what.by === you,
        );
      };
    case 'gathered':
      return ({ at }, places) => {
        hear('steal');
        at(arrive, () => land(null));
        return Object.entries(what.from).flatMap(([id, count]) =>
          swarm(
            places.of(id, what.good),
            places.of(what.by, what.good),
            goodArt(what.good),
            count,
            what.by === you,
          ),
        );
      };
    case 'traded':
      return ({ at }, places) => {
        hear('trade');
        at(arrive, () => land(null));
        const { by, trade } = what;
        const other = (good: Good) =>
          what.with === null ? places.supply : places.of(what.with, good);
        const own = (good: Good) => places.of(by, good);
        return [
          ...send(trade.map((n) => Math.max(0, n)) as Goods, other, own, by === you),
          ...send(
            minus(none(), trade).map((n) => Math.max(0, n)) as Goods,
            own,
            other,
            what.with === you,
          ),
        ];
      };
    case 'route':
      return () => {
        land(null);
        if (what.to === null) return undefined;
        hear('prize');
        if (longestRoute(after, what.to).length > 0) change({ route: what.to });
        return undefined;
      };
    case 'circle':
      return () => {
        hear('prize');
        land(null);
        return undefined;
      };
    case 'won':
      return () => {
        hear('win');
        land(null);
        return undefined;
      };
  }
}

/** Shows one thing that happens, from start to end. */
export function Scene(props: SceneProps & { lasts: number }) {
  const { step, view, nameOf, lasts, finish } = props;
  const [flights, setFlights] = useState<readonly Flight[]>([]);
  useScript((run) => {
    const seen = act(props)(run, new Places(props));
    if (seen !== undefined && !run.calm) setFlights(seen);
    run.at(lasts, finish);
  });
  const card = cardOf(step, view.you);
  return (
    <>
      {flights.map((flight, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they all leave at once and never change
        <Flying key={i} {...flight} />
      ))}
      {card === null ? null : (
        <ShownCard card={card} what={step.what} {...{ view, nameOf }} />
      )}
    </>
  );
}

/** The card that everyone sees played, or that you alone see drawn. */
function cardOf({ what, after }: Step, you: string | null): CardKind | null {
  if (what.type === 'played') return what.card;
  if (what.type !== 'bought' || what.by !== you) return null;
  return after.cards?.at(-1)?.kind ?? null;
}

function ShownCard({
  card,
  what,
  view,
  nameOf,
}: {
  card: CardKind;
  what: Happening;
  view: SkyfolkView;
  nameOf: NameOf;
}) {
  const by = 'by' in what && what.by !== null ? what.by : '';
  const drawn = what.type === 'bought';
  return (
    <div className={cards.big}>
      <div className={cards.come}>
        <Card
          kind={card}
          sways
          text={drawn ? cardWords.drawn(card, isLandmark(card)) : CARDS[card].text}
        />
      </div>
      <p
        className={cards.by}
        style={{ background: SIDES[sideOf(view.players, by)].colour }}
      >
        {drawn || isLandmark(card)
          ? cardWords.drew
          : cardWords.plays(capital(nameOf(by)), card)}
      </p>
    </div>
  );
}

/** Something small that rises, waits a moment, and flies to whoever gets it. */
function Flying({ from, to, art, delay, heard }: Flight) {
  const picture = useRef<HTMLImageElement>(null);
  useScript(({ move, at }) => {
    const put = (x: number, y: number, scale: number) =>
      `translate(${x}px, ${y}px) scale(${scale})`;
    const [x, y] = from;
    move(
      picture.current,
      [
        { transform: put(x, y, 0.2), opacity: 0 },
        { transform: put(x, y - 62, 1), opacity: 1, offset: 0.3, easing: 'ease-in-out' },
        {
          transform: put(x, y - 62, 1),
          opacity: 1,
          offset: 0.42,
          easing: 'cubic-bezier(0.5, 0, 0.8, 0.5)',
        },
        { transform: put(...to, 0.6), opacity: 1, offset: 0.98 },
        { transform: put(...to, 0.6), opacity: 0 },
      ],
      { duration: PACE.flight - 200, delay, fill: 'both' },
    );
    if (heard) at(PACE.flight - 230 + delay, () => hear('gain'));
  });
  return <img ref={picture} src={art} alt="" className={s.flying} />;
}
