import type { StageSize } from '@mh-tabletop/ui';
import { type RefObject, useRef, useState } from 'react';

import { keyArt } from '../art';
import { words } from '../content/words';
import type { Chamber, Opening } from '../types';
import { BigDoor } from './Door';
import { fitted } from './layout';
import s from './scene.module.css';
import { hear } from './sound/play';
import { burst } from './sparks';
import { dealTime, NEXT_DOOR, OPENING, ROUND_OVER, slabAt } from './staging';
import { type Run, useScript } from './use-script';

type Sparks = RefObject<HTMLCanvasElement | null>;

/** Every door on the table, or those `which` picks. */
const doorsOf = (which = '') => document.querySelectorAll(`[data-door]${which}`);

/** The middle of something, seen from the top left of what the scene is drawn in. */
function placeIn(scene: Element, thing: Element | null | undefined) {
  if (thing == null) return null;
  const from = scene.getBoundingClientRect();
  const { left, top, width, height } = thing.getBoundingClientRect();
  return { x: left - from.left + width / 2, y: top - from.top + height / 2, width };
}

/** How wide the door is while it is opened. */
const bigDoor = ({ width, height }: StageSize) =>
  Math.round(Math.min(420, Math.max(110, Math.min(width * 0.6, height * 0.36))));

const GLOW: Record<Chamber, string> = {
  gold: 'drop-shadow(0 0 45px #ffc04a)',
  fire: 'drop-shadow(0 0 55px #ff5a1e)',
  empty: 'none',
};

/** The heart of the game: the key flies, the lock turns, a moment of waiting, the slab goes up. */
export function OpenScene({
  opening: { of, door, found },
  tense,
  title,
  stage,
  sparks,
  done,
}: {
  opening: Opening;
  tense: boolean;
  title: string;
  stage: StageSize;
  sparks: Sparks;
  done(): void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [said, setSaid] = useState<'nothing' | 'title' | 'tense' | 'found'>('nothing');
  const width = bigDoor(stage);
  const middle = { x: stage.width / 2, y: stage.height * 0.45 };

  useScript(({ at, move, calm }: Run) => {
    const scene = root.current;
    if (scene === null) return;
    // Screen readers tell only what changes once it is there.
    at(60, () => setSaid('title'));
    const part = (name: string) => scene.querySelector(`[data-part="${name}"]`);
    const big = part('big');
    const key = part('key');
    const small = placeIn(scene, document.querySelector(`[data-door="${of}:${door}"]`));
    const away =
      small === null
        ? 'scale(0.2)'
        : `translate(${small.x - middle.x}px, ${small.y - middle.y}px) scale(${(small.width / width) * 1.515})`;
    move(part('veil'), [{ opacity: 0 }, { opacity: 1 }], { duration: 350 });
    move(big, [{ transform: away }, { transform: 'none' }], {
      duration: 520,
      easing: 'cubic-bezier(0.3, 0, 0.15, 1)',
    });

    // The key is drawn as large as it is at the lock.
    const size = width * 0.3;
    const rest = placeIn(scene, document.querySelector('[data-key]'));
    const lock = { x: middle.x, y: middle.y + width * 0.52 };
    const start = rest ?? { ...lock, width: size };
    const held = (turn: number) =>
      `translate(${lock.x}px, ${lock.y}px) rotate(${turn}deg)`;
    hear('key');
    move(
      key,
      [
        {
          transform: `translate(${start.x}px, ${start.y}px) rotate(0deg) scale(${start.width / size})`,
        },
        { transform: held(180) },
      ],
      { duration: OPENING.fly, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' },
    );
    at(OPENING.fly, () => {
      hear('lock');
      move(key, [{ transform: held(180) }, { transform: held(270) }], {
        duration: OPENING.turn,
        fill: 'forwards',
      });
    });
    at(OPENING.fly + OPENING.turn, () => {
      if (tense) {
        hear('wait');
        setSaid('tense');
      }
      move(key, [{ opacity: 1 }, { opacity: 0 }], {
        duration: 250,
        fill: 'forwards',
      });
    });

    const slab = slabAt(tense);
    at(slab, () => {
      hear('slab');
      hear(found, 370);
      move(
        big?.querySelector('[data-slab]'),
        [
          { transform: 'none' },
          { transform: 'translateY(-16%)', offset: 0.4 },
          { transform: 'translateY(-72%)' },
        ],
        { duration: 760, easing: 'cubic-bezier(0.6, 0, 0.4, 1)', fill: 'forwards' },
      );
      if (calm) return;
      burst(sparks.current, 'dust', { x: middle.x, y: middle.y - width * 0.28 }, 46);
      move(
        big,
        [0, 2, -2, 1.5, -1.5, 1, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 240, iterations: 3 },
      );
    });
    const shown = slab + OPENING.slab;
    at(shown, () => {
      setSaid('found');
      if (found === 'empty' || calm) return;
      burst(sparks.current, found, middle, 110);
      if (found === 'fire') {
        move(part('flash'), [{ opacity: 0 }, { opacity: 0.55 }, { opacity: 0 }], {
          duration: 700,
        });
      }
    });
    const back = shown + (found === 'empty' ? OPENING.empty : OPENING.find);
    at(back, () => {
      move(part('title'), [{ opacity: 1 }, { opacity: 0 }], {
        duration: 200,
        fill: 'forwards',
      });
      move(part('veil'), [{ opacity: 1 }, { opacity: 0 }], {
        duration: 350,
        fill: 'forwards',
      });
      move(big, [{ transform: 'none' }, { transform: away }], {
        duration: OPENING.back,
        easing: 'ease-in',
        fill: 'forwards',
      });
    });
    at(back + OPENING.back, done);
  });

  const text = { nothing: '', title, tense: words.tense, found: words.revealed[found] }[
    said
  ];
  return (
    <div ref={root} className={s.scene}>
      <div data-part="veil" className={s.veil} />
      <div
        data-part="big"
        className={s.big}
        style={{
          left: middle.x,
          top: middle.y,
          width,
          filter: said === 'found' ? GLOW[found] : 'none',
        }}
      >
        <BigDoor found={found} />
      </div>
      <img
        data-part="key"
        src={keyArt}
        alt=""
        draggable={false}
        className={s.key}
        style={{ width: width * 0.3 }}
      />
      <div data-part="flash" className={s.flash} />
      <p
        data-part="title"
        role="status"
        className={said === 'found' ? `${s.title} ${s.found}` : s.title}
        style={{
          top: middle.y + width * 0.7,
          // A long title gets smaller before it takes a second line.
          fontSize:
            said === 'found'
              ? undefined
              : fitted(text, stage.width - 24, stage.unit * 1.5),
        }}
      >
        {text}
      </p>
    </div>
  );
}

/** From where a door stands to the middle of the table. */
function toMiddle(door: Element, scene: Element) {
  const place = placeIn(scene, door);
  const { width, height } = scene.getBoundingClientRect();
  return place === null
    ? ''
    : `translate(${width / 2 - place.x}px, ${height / 2 - place.y}px)`;
}

/** The round is over: a torch goes out, and everything that is still closed is gathered in. */
export function RoundOverScene({
  last,
  onDark,
  done,
}: {
  /** Nothing comes after it. */
  last: boolean;
  onDark(): void;
  done(): void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useScript(({ at, move }) => {
    at(ROUND_OVER.word, () => {
      hear('torch');
      onDark();
    });
    const clear = ROUND_OVER.word + ROUND_OVER.torch;
    at(clear, () => {
      const scene = root.current;
      if (last || scene === null) return;
      hear('ready');
      for (const door of doorsOf('[data-closed]')) {
        move(
          door,
          [
            { transform: 'none' },
            { transform: `${toMiddle(door, scene)} scale(0.7)`, opacity: 0 },
          ],
          { duration: 480, easing: 'ease-in', fill: 'forwards' },
        );
      }
      for (const door of doorsOf(':not([data-closed])')) {
        move(door, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' });
      }
    });
    at(clear + ROUND_OVER.clear, done);
  });
  return <div ref={root} className={s.scene} />;
}

/** Everyone's chambers fly out from the middle. */
export function DealScene({ done }: { done(): void }) {
  const root = useRef<HTMLDivElement>(null);
  useScript(({ at, move, calm }) => {
    const scene = root.current;
    if (scene === null) return;
    const doors = [...doorsOf()];
    for (const [i, door] of doors.entries()) {
      const delay = i * NEXT_DOOR;
      if (i % 3 === 0) hear('deal', delay + 360);
      move(
        door,
        [
          {
            transform: `${toMiddle(door, scene)} rotate(${Math.random() * 60 - 30}deg)`,
            opacity: 0,
          },
          { opacity: 1, offset: 0.3 },
          { transform: 'none' },
        ],
        {
          duration: 420,
          delay,
          fill: 'backwards',
          easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)',
        },
      );
    }
    at(calm ? 900 : dealTime(doors.length), done);
  });
  return <div ref={root} className={s.scene} />;
}
