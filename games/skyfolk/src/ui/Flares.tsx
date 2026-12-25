import { Owl, type TableProps } from '@mh-tabletop/ui';
import { type CSSProperties, useEffect, useRef } from 'react';

import { SIDES, sideOf } from '../content/people';
import { capital, things } from '../content/words';
import type { SkyfolkIntent, SkyfolkView } from '../types';
import { FLARE, type Flare, gardenOf } from './flare';
import s from './flares.module.css';
import { shapeOf, tagAt } from './layout';
import { usePlaying } from './Playing';
import { namesAt } from './Prompt';
import { hearFlare } from './sound/play';
import { gardenName } from './turns';

type Props = TableProps<SkyfolkView, SkyfolkIntent>;

/** A short push in the hand that holds the phone. */
const FELT = 14;

/** How you send your own. */
export interface Sender {
  /** Whether one would go up now. */
  ready(): boolean;
  /** Sends one over a garden; false when none went up. */
  send(at: number): boolean;
}

/**
 * Lights the flares that others send, and returns what sends your own: `null`
 * for whoever only watches, and once the game is over. Each player has one at a time.
 */
export function useFlares({
  view,
  you,
  signals,
  connected,
}: Pick<Props, 'view' | 'you' | 'signals' | 'connected'>): Sender | null {
  const { world, winner, setFlares } = usePlaying(view);
  const burning = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const count = useRef(0);
  const { players } = view;
  const show = (by: string, at: number) => {
    if (world === null || winner !== null || !players.includes(by)) return;
    count.current += 1;
    const flare: Flare = { id: count.current, by, at };
    const side = sideOf(players, by);
    world.flare(side, at);
    hearFlare(side);
    // A new one takes the place of theirs before, which may only have come late.
    clearTimeout(burning.current.get(by));
    setFlares((now) => [...now.filter((one) => one.by !== by), flare]);
    const over = () => {
      burning.current.delete(by);
      setFlares((now) => now.filter(({ id }) => id !== flare.id));
    };
    burning.current.set(by, setTimeout(over, FLARE.lasts * 1000));
  };
  const latest = useRef(show);
  latest.current = show;

  useEffect(
    () =>
      signals.follow((from, signal) => {
        const at = gardenOf(signal);
        // Your own burns from the moment you send it.
        if (at !== null && from !== you) latest.current(from, at);
      }),
    [signals, you],
  );
  useEffect(() => {
    const all = burning.current;
    return () => {
      for (const timer of all.values()) clearTimeout(timer);
      all.clear();
      setFlares(() => []);
    };
  }, [setFlares]);

  if (you === null || view.step.kind === 'over') return null;
  const ready = () => world !== null && connected && !burning.current.has(you);
  return {
    ready,
    send(at) {
      if (!ready() || !signals.send({ flare: at })) return false;
      navigator.vibrate?.(FELT);
      show(you, at);
      return true;
    },
  };
}

/** How far above the bottom edge the sign for whoever watches reaches, in px. */
const SIGN = 58;
/** How far the arrow is from the name, in px. */
const APART = 7;

/** Who sent the flares that burn, beside their light. */
export function Flares(props: Props) {
  const { view, you, stage, insets } = props;
  const { flares, world } = usePlaying(view);
  const list = useRef<HTMLDivElement>(null);
  const { players } = view;
  const under = you === null && shapeOf(stage) !== 'short' ? SIGN : 0;
  useEffect(() => {
    if (world === null || flares.length === 0) return;
    const free = { ...insets, bottom: insets.bottom + under };
    // The light sinks and the camera moves, so a name is somewhere else in every picture.
    let next = 0;
    const follow = () => {
      next = requestAnimationFrame(follow);
      const put: { x: number; y: number }[] = [];
      flares.forEach(({ by }, i) => {
        const tag = list.current?.children[i];
        const seen = world.flareAt(sideOf(players, by));
        if (seen === null || !(tag instanceof HTMLElement)) return;
        const at = tagAt(seen, players.length, stage, free, put);
        put.push(at);
        const { style, dataset } = tag;
        style.transform = `translate(${at.x}px, ${at.y}px)`;
        dataset.away = String(at.towards !== null);
        const name = tag.querySelector('b');
        if (at.towards === null || name === null) return;
        // From the middle of the name to its edge, on the way there.
        const out = Math.min(
          name.offsetWidth / 2 / Math.abs(Math.cos(at.towards)),
          name.offsetHeight / 2 / Math.abs(Math.sin(at.towards)),
        );
        style.setProperty('--towards', `${at.towards}rad`);
        style.setProperty('--out', `${out + APART}px`);
      });
    };
    follow();
    return () => cancelAnimationFrame(next);
  }, [world, flares, players, stage, insets, under]);
  return (
    <div ref={list} aria-live="polite" className={s.flares}>
      {flares.map((flare) => (
        <Tag key={flare.id} flare={flare} {...props} />
      ))}
    </div>
  );
}

function Tag({ flare: { by, at }, ...props }: Props & { flare: Flare }) {
  const { view, room, you } = props;
  const name = by === you ? null : capital(namesAt(props)(by));
  const owl = room.seats.find(({ id }) => id === by)?.owl;
  const { colour } = SIDES[sideOf(view.players, by)];
  return (
    <div
      data-place="flare"
      className={s.tag}
      style={{ '--side': colour } as CSSProperties}
    >
      <i aria-hidden="true" className={s.arrow} />
      <b aria-hidden="true">
        {owl === undefined ? null : (
          <span className={s.owl}>
            <Owl owl={owl} />
          </span>
        )}
        <span>{name ?? 'You'}</span>
      </b>
      <span className={s.told}>{things.flared(name, gardenName(view, at))}</span>
    </div>
  );
}
