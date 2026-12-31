import { type Run, useScript } from '@mh-tabletop/ui';
import { type CSSProperties, type RefObject, useRef, useState } from 'react';

import { isLandmark } from '../content';
import { SIDES, sideOf } from '../content/people';
import { capital, cardText, cardWords, type NameOf } from '../content/words';
import { ALL_GOODS, minus, none } from '../goods';
import { longestRoute } from '../island';
import { cornerOf, hexOf } from '../land';
import { landOf, placeOf, planOf } from '../maps';
import { lengthOf, PACE } from '../pace';
import type { CardKind, Good, Goods, Happening, SkyfolkView, Wonder } from '../types';
import { backArt, giftArt, goodArt, kiteArt } from './art';
import { Card } from './Card';
import cards from './card.module.css';
import { Gust } from './Gust';
import type { Plan } from './Playing';
import s from './scene.module.css';
import { hear } from './sound/play';
import type { SoundName } from './sound/recipes';
import type { Shown, Step } from './staging';
import { GUST, HITS, type Point, wakes } from './storm';
import type { World } from './world/world';

interface Flight {
  from: Point;
  to: Point;
  art: string;
  delay: number;
  /** It comes to you, so you hear it. */
  heard: boolean;
  /** It is sucked up in the storm. */
  sucked?: boolean;
  /** A gust from here carries it. */
  gust?: Point;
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
  /** The lanterns or the kites on someone's cloth, your own too. */
  flag(id: string): Point {
    return this.#middle(`flag-${id}`);
  }
  /** What lies at a small island. */
  gift(at: number): Point {
    return this.#world?.screen({ what: 'gift', at }) ?? this.supply;
  }
  /** A kite of a village, or a spare one once it has no more. */
  kite(at: number, i: number): Point {
    return this.#world?.kite(at, i) ?? this.#middle('spare');
  }
  /** What stands for a good of someone's: in your hand, or their banner. */
  holder(id: string, good: Good = 2): Element | null {
    return document.querySelector(
      `[data-spot="${CSS.escape(id === this.#you ? `hand-${good}` : `player-${id}`)}"]`,
    );
  }
  /** The raiders' fleet, while it is about. */
  fleet(at: number | null): Point {
    return at === null
      ? this.supply
      : (this.#world?.screen({ what: 'fleet', at }) ?? this.supply);
  }
  get cloud(): Point {
    return this.#world?.cloud() ?? this.supply;
  }
  /** Where a good is torn away to: the storm's cloud, or the raider. */
  thief(raider: number | null): Point {
    if (raider === null) return this.cloud;
    return this.#world?.screen({ what: 'raider', at: raider }, true) ?? this.supply;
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

/** The time between two kites that a roll brings, and between the first and the last, in ms. */
const KITES = { apart: 90, all: 450 };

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

/** How long the storm takes to suck up one good, and between the first and the last, in ms. */
const SUCKED = { lasts: 930, apart: 330 };
/** How a hand or a banner moves when something is torn from it, and when it gets something. */
const TORN: Keyframe[] = [
  { rotate: '0deg', translate: '0 0' },
  { rotate: '14deg', translate: '5px 3px', offset: 0.12 },
  { rotate: '-9deg', offset: 0.35 },
  { rotate: '5deg', offset: 0.6 },
  { rotate: '-2deg', offset: 0.8 },
  { rotate: '0deg', translate: '0 0' },
];
const GETS: Keyframe[] = [{ scale: 1 }, { scale: 1.16 }, { scale: 1 }];

interface Act {
  play(run: Run, places: Places): Flight[] | undefined;
}

/** All that happened before this step, as far as it is known. */
const before = ({ step, view: { happened, total } }: Pick<SceneProps, 'step' | 'view'>) =>
  happened.slice(0, Math.max(0, happened.length - (total - step.id)));

/** What happened last before this step, of these kinds; `null` when it is not known any more. */
function lastOf<T extends Happening['type']>(
  { step, view }: SceneProps,
  ...types: readonly T[]
): Extract<Happening, { type: T }> | null {
  return (
    before({ step, view }).findLast((what): what is Extract<Happening, { type: T }> =>
      (types as readonly string[]).includes(what.type),
    ) ?? null
  );
}

/** Where the goods come from that someone starts with or found: gardens around a home, or one behind the clouds. */
function sourcesOf(props: SceneProps, found: boolean): number[] {
  const from = lastOf(props, 'placed', 'found');
  const { board } = props.now;
  if (from?.type === 'found') {
    if (!found) return [];
    // One piece may open more than one: what is chosen comes from the golden ones.
    const news = before(props);
    if (news.at(-1) === from && from.garden.kind !== 'golden') return [from.at];
    const since = news.findLastIndex(({ type }) =>
      ['placed', 'built', 'sailed'].includes(type),
    );
    return news
      .slice(since + 1)
      .flatMap((what) =>
        what.type === 'found' && what.garden.kind === 'golden' ? [what.at] : [],
      );
  }
  if (from === null || from.what !== 'cottage') return [];
  return cornerOf(landOf(board), from.at).hexes.filter((hex) =>
    found
      ? board.gardens[hex]?.kind === 'golden'
      : (board.gardens[hex]?.good ?? null) !== null,
  );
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
  const sounds = new Set(
    hexes.flatMap((hex): SoundName[] => {
      const { good = null, kind } = now.board.gardens[hex] ?? {};
      if (kind === 'golden') return ['golden'];
      return good === null ? [] : [`garden${good}`];
    }),
  );
  let wait = 40;
  for (const sound of sounds) {
    hear(sound, wait);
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
  const isGolden = (hex: number) => now.board.gardens[hex]?.kind === 'golden';
  const fly = (hex: number, count: number, good: Good, by: string) => {
    const due = left[by];
    if (due === undefined) return [];
    const n = Math.min(count, due[good] ?? 0);
    due[good] = (due[good] ?? 0) - n;
    return swarm(
      places.garden(hex),
      places.of(by, good),
      goodArt(good),
      n,
      by === view.you,
      250,
    );
  };
  // What is left when the others have given came from the golden gardens.
  return hexes
    .toSorted((a, b) => Number(isGolden(a)) - Number(isGolden(b)))
    .flatMap((hex) => {
      const homes = hexOf(landOf(now.board), hex).corners.flatMap(
        (corner) => now.homes[corner] ?? [],
      );
      return homes.flatMap(({ by, windmill }) => {
        const count = windmill ? 2 : 1;
        const good = now.board.gardens[hex]?.good ?? null;
        if (good !== null) return fly(hex, count, good, by);
        if (!isGolden(hex)) return [];
        return Array.from({ length: count }).flatMap(() => {
          const any = ALL_GOODS.find((one) => (left[by]?.[one] ?? 0) > 0);
          return any === undefined ? [] : fly(hex, 1, any, by);
        });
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

/** How long the fleet and the stormships are at each other before goods are lost, in ms. */
const CLASHES = 700;

/** Points out a wonder for a moment. */
function shows({ world, view }: SceneProps, wonder: Wonder) {
  const { map } = view.board;
  const site = planOf(map)?.wonders?.sites[wonder];
  if (map !== undefined && site !== undefined)
    world?.point({ what: 'wonder', at: placeOf(map, site) });
}

/** What is seen and heard of one happening. */
function act(props: SceneProps): Act['play'] {
  const { step, view, world, land, change } = props;
  const { what, after } = step;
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
    case 'harbour':
      return () => {
        hear('bridge');
        land(null);
        if (what.by !== you) world?.point({ what: 'harbour', at: what.at });
        return undefined;
      };
    case 'sailed':
      return ({ at }) => {
        hear('sail');
        land(null);
        if (what.by !== you)
          at(PACE.sail, () => world?.point({ what: 'airship', at: what.to }));
        return undefined;
      };
    case 'found':
      return () => {
        hear('clouds');
        land(null);
        return undefined;
      };
    case 'shore':
      return () => {
        hear('prize');
        land(null);
        world?.point({ what: 'cottage', at: what.at });
        return undefined;
      };
    case 'raider':
      return ({ at, calm }) => {
        hear('raider');
        land(null);
        if (!calm && what.to !== null)
          at(PACE.storm * HITS, () => navigator.vibrate?.([18, 40, 30]));
        return undefined;
      };
    case 'goods':
      return ({ at }, places) => {
        const to = (good: Good) => places.of(what.to, good);
        const heard = what.to === you;
        if (what.spoils) {
          // The raiders leave it behind.
          at(arrive, () => land(null));
          const fleet = places.fleet(props.now.prowler ?? null);
          return send(what.goods, () => fleet, to, heard);
        }
        const hexes = sourcesOf(props, what.found === true);
        world?.give(hexes);
        sing(props, hexes);
        at(arrive, () => land(null));
        const [first] = hexes;
        if (what.found)
          return first === undefined
            ? undefined
            : send(what.goods, () => places.garden(first), to, heard);
        return hexes.flatMap((hex) => {
          const good = props.now.board.gardens[hex]?.good ?? 0;
          return swarm(places.garden(hex), to(good), goodArt(good), 1, heard);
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
        if (what.type === 'rolled' && wakes(what.dice) && view.storm >= 0)
          at(rolls + lies, () => {
            hear('seven');
            if (world === null) return;
            world.stormy = true;
            world.strike();
          });
        return undefined;
      };
    case 'harvest':
      return ({ at }, places) => {
        at(PACE.flight + 200, () => land(null));
        return harvest(props, what.got, places);
      };
    case 'prowled':
      return () => {
        hear('raider');
        land(null);
        return undefined;
      };
    case 'raided':
      return ({ at, calm }, places) => {
        const { who, strength, against, lost, count } = what;
        const mine = who === you;
        const fleet = places.fleet(props.now.prowler ?? null);
        hear('clash');
        if (mine && !calm) at(0, () => navigator.vibrate?.([18, 40, 30]));
        if (strength <= against) {
          land(null);
          return undefined;
        }
        at(CLASHES, () => {
          if (count > 0) hear('steal');
          land(null);
        });
        const from = (good: Good) => places.of(who, good);
        const flights =
          lost === null
            ? swarm(from(0), fleet, backArt, count, false)
            : send(lost, from, () => fleet, false);
        return flights.map((flight) => ({ ...flight, delay: flight.delay + CLASHES }));
      };
    case 'armed':
      return () => {
        hear('armed');
        land(null);
        world?.point({ what: 'airship', at: what.at });
        return undefined;
      };
    case 'attacked':
      return ({ at, calm }, places) => {
        const { rolls, lies } = PACE.dice;
        const { by, strength, against } = what;
        hear('dice');
        world?.point({ what: 'roost', at: what.at });
        const from = by === you ? places.supply : places.of(by);
        world?.roll([strength], from, rolls, lies);
        at(calm ? 0 : rolls + lies, () => {
          hear(against > strength ? 'clash' : 'gust');
          land(null);
        });
        return undefined;
      };
    case 'freed':
      return () => {
        hear('prize');
        land(null);
        world?.point({ what: 'cottage', at: what.at });
        return undefined;
      };
    case 'claimed':
      return () => {
        hear('card');
        land(null);
        shows(props, what.wonder);
        return undefined;
      };
    case 'raised':
      return () => {
        hear('raised');
        land(null);
        shows(props, what.wonder);
        return undefined;
      };
    case 'returned':
      return (_, places) => {
        if (view.storm < 0) {
          land(null);
          return send(
            what.goods,
            (good) => places.of(what.by, good),
            () => places.supply,
            false,
          );
        }
        const flights = send(
          what.goods,
          (good) => places.of(what.by, good),
          () => places.cloud,
          false,
        );
        hear('gust');
        land(null);
        // However many there are, they are gone in time.
        const apart = Math.min(90, SUCKED.apart / flights.length);
        return flights.map((flight, i) => ({
          ...flight,
          sucked: true,
          delay: i * apart,
        }));
      };
    case 'storm':
      return ({ at, calm }) => {
        hear('storm');
        land(null);
        if (!calm) at(PACE.storm * HITS, () => navigator.vibrate?.([18, 40, 30]));
        return undefined;
      };
    case 'took':
      return ({ at }, places) => {
        const { gift, by } = what;
        hear(
          gift.kind === 'lantern' ? 'lantern' : gift.kind === 'card' ? 'card' : 'prize',
        );
        // A card of your own is shown to you, large.
        const shows = gift.kind === 'card' && by === you;
        if (shows) land(null);
        else {
          land(['gifts']);
          at(arrive, () => land(null));
        }
        return shows
          ? undefined
          : swarm(places.gift(what.at), places.flag(by), giftArt(gift), 1, by === you);
      };
    case 'village':
      return ({ at }, places) => {
        if (!what.kite) {
          land(null);
          return undefined;
        }
        hear('kite');
        const left = props.now.villages?.[what.at]?.left ?? 0;
        const from = places.kite(what.at, left - 1);
        land(['villages']);
        at(arrive, () => land(null));
        return swarm(from, places.flag(what.by), kiteArt, 1, what.by === you);
      };
    case 'kites':
      return ({ at }, places) => {
        if (what.from.length === 0) {
          land(null);
          return undefined;
        }
        hear('kite');
        const known = props.now.villages ?? {};
        const flights = what.from.flatMap((village) =>
          village.to.map((id, i) => ({
            from: places.kite(village.at, (known[village.at]?.left ?? 0) - 1 - i),
            id,
          })),
        );
        land(['villages', 'spare']);
        at(PACE.flight + 200, () => land(null));
        const apart = Math.min(KITES.apart, KITES.all / flights.length);
        return flights.flatMap(({ from, id }, i) =>
          swarm(from, places.flag(id), kiteArt, 1, id === you, i * apart),
        );
      };
    case 'stolen':
      return ({ at, calm, move }, places) => {
        if (view.storm < 0) {
          // Nothing blows here: they just take it.
          const { good, from, by } = what;
          const art = good === null ? backArt : goodArt(good);
          hear('steal');
          at(arrive, () => land(null));
          const [start, goal] = [from, by].map((id) => places.of(id, good ?? undefined));
          return swarm(start ?? places.supply, goal ?? places.supply, art, 1, by === you);
        }
        hear('gust');
        const lasts = lengthOf(what);
        const [tears, lands] = [lasts * GUST.tears, lasts * GUST.lands];
        at(lands, () => land(null));
        const good = what.good ?? undefined;
        const [from, to] = [what.from, what.by] as const;
        if (!calm) {
          move(places.holder(from, good), TORN, { delay: tears, duration: 800 });
          move(places.holder(to, good), GETS, { delay: lands - 60, duration: 240 });
          if (from === you) at(tears, () => navigator.vibrate?.(40));
        }
        if (to === you) at(lands, () => hear('gain'));
        return [
          {
            from: what.kite ? places.flag(from) : places.of(from, good),
            to: what.kite ? places.flag(to) : places.of(to, good),
            art: what.kite ? kiteArt : what.good === null ? backArt : goodArt(what.good),
            delay: 0,
            heard: false,
            gust: places.thief(
              lastOf(props, 'storm', 'raider')?.type === 'raider'
                ? (props.now.raider ?? null)
                : null,
            ),
          },
        ];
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
        <Flown key={i} lasts={lasts} {...flight} />
      ))}
      {card === null ? null : (
        <ShownCard card={card} what={step.what} {...{ view, nameOf }} />
      )}
    </>
  );
}

/** The way that something takes through the air. */
function Flown({ lasts, gust, sucked, ...flight }: Flight & { lasts: number }) {
  if (gust !== undefined) return <Gust storm={gust} lasts={lasts} {...flight} />;
  return sucked ? <Sucked {...flight} /> : <Flying {...flight} />;
}

/** The card that everyone sees played, or that you alone see drawn. */
function cardOf({ what, after }: Step, you: string | null): CardKind | null {
  if (what.type === 'played') return what.card;
  const drawn =
    what.type === 'bought' || (what.type === 'took' && what.gift.kind === 'card');
  if (!drawn || what.by !== you) return null;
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
  const found = what.type === 'took';
  const drawn = found || what.type === 'bought';
  const raided = view.roosts !== undefined;
  const { colour, ink } = SIDES[sideOf(view.players, by)];
  return (
    <div className={cards.big}>
      <div className={cards.come}>
        <Card
          kind={card}
          sways
          text={
            drawn
              ? cardWords.drawn(card, isLandmark(card), raided)
              : cardText(card, raided)
          }
        />
      </div>
      <p className={cards.by} style={{ '--side': colour, '--ink': ink } as CSSProperties}>
        {found
          ? cardWords.found
          : drawn || isLandmark(card)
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

/** Something small that whirls into the storm. */
function Sucked({ from, to, art, delay }: Flight) {
  const picture = useRef<HTMLImageElement>(null);
  useScript(({ move }) => {
    const own = delay / 40;
    const frames = Array.from({ length: 21 }, (_, i): Keyframe => {
      const k = i / 20;
      const gone = k * k * (2.4 - 1.4 * k);
      const wide = Math.sin(k * Math.PI) * 60;
      const x = from[0] + (to[0] - from[0]) * gone + Math.cos(own + k * 9) * wide;
      const y = from[1] + (to[1] - from[1]) * gone + Math.sin(own + k * 9) * wide;
      return {
        opacity: 1,
        transform: `translate(${x}px, ${y}px) rotate(${k * 500}deg) scale(${1.2 - gone * 0.9})`,
      };
    });
    move(picture.current, frames, { delay, duration: SUCKED.lasts });
  });
  return <img ref={picture} src={art} alt="" className={s.flying} />;
}
