/** The pieces that scenes are made of: beams, flying cells and cards, and the blast. */
import { type StageSize, useReducedMotionSafe } from '@mh-tabletop/ui';
import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react';

import { cellArt } from '../art';
import { MOST_FLYING, PACE } from '../pace';
import { CrewCard } from './CrewCard';
import s from './effects.module.css';
import type { Point } from './layout';
import { hear } from './sound/play';
import { useScript } from './use-script';

const px = ({ x, y }: Point) => `${x}px ${y}px`;

/** Light that runs from one place to another. */
export function Beam({
  from,
  to,
  colour,
  time = 650,
}: {
  from: Point;
  to: Point;
  colour: string;
  time?: number;
}) {
  const beam = useRef<HTMLDivElement>(null);
  useScript(({ move }) =>
    move(
      beam.current,
      [
        { clipPath: 'inset(-20px 100% -20px 0)', opacity: 1 },
        { clipPath: 'inset(-20px 0 -20px 0)', opacity: 1, offset: 0.5 },
        { clipPath: 'inset(-20px 0 -20px 100%)', opacity: 0.4 },
      ],
      { duration: time, easing: 'ease-in', fill: 'both' },
    ),
  );
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  return (
    <div
      ref={beam}
      className={s.beam}
      style={
        {
          '--c': colour,
          left: from.x,
          top: from.y,
          width: Math.hypot(to.x - from.x, to.y - from.y),
          rotate: `${angle}rad`,
        } as CSSProperties
      }
    />
  );
}

/** A ring of light that spreads over the table. */
export function Pulse({ at, colour, size }: { at: Point; colour: string; size: number }) {
  const ring = useRef<HTMLDivElement>(null);
  useScript(({ move }) =>
    move(
      ring.current,
      [
        { scale: 0.4, opacity: 1 },
        { scale: 3, opacity: 0 },
      ],
      { duration: 900, easing: 'ease-out', fill: 'both' },
    ),
  );
  return (
    <div
      ref={ring}
      className={s.pulse}
      style={
        {
          '--c': colour,
          left: at.x,
          top: at.y,
          width: size,
          height: size * 0.46,
        } as CSSProperties
      }
    />
  );
}

/** Cells that go from one place to another, one after the other. */
export function FlyingCells({
  from,
  to,
  count,
  size,
}: {
  from: Point;
  to: Point;
  count: number;
  size: number;
}) {
  const all = useRef<HTMLDivElement>(null);
  useScript(({ move, calm }) => {
    const top = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 10 };
    for (const [i, cell] of [...(all.current?.children ?? [])].entries()) {
      const delay = i * PACE.nextCell;
      move(
        cell,
        [
          { translate: px(from), scale: 0.5, opacity: 0 },
          { translate: px(top), scale: 1.25, opacity: 1, rotate: '160deg' },
          { translate: px(to), scale: 0.6, opacity: 1, rotate: '360deg' },
        ],
        { duration: PACE.cell, delay, easing: 'ease-in-out', fill: 'both' },
      );
      if (!calm || i === 0) hear('cell', delay + PACE.cell * 0.8);
    }
  });
  return (
    <div ref={all}>
      {Array.from({ length: Math.min(count, MOST_FLYING) }, (_, i) => (
        <img
          // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
          key={i}
          src={cellArt}
          alt=""
          draggable={false}
          className={s.cell}
          style={{ width: size }}
        />
      ))}
    </div>
  );
}

/** Something in the air, which a scene moves by its middle. */
export function Flying({
  width,
  children,
  ref,
}: {
  width: number;
  children: ReactNode;
  ref: React.Ref<HTMLDivElement>;
}) {
  return (
    <div ref={ref} className={s.flying} style={{ width }}>
      <div className={s.middle}>{children}</div>
    </div>
  );
}

/** Cards that change places with the deck: as many go as come. */
export function Trade({
  player,
  deck,
  size,
  ways,
}: {
  player: Point;
  deck: Point;
  size: number;
  ways: readonly ('out' | 'in')[];
}) {
  const all = useRef<HTMLDivElement>(null);
  useScript(({ move }) => {
    for (const [i, card] of [...(all.current?.children ?? [])].entries()) {
      const [from, to] = ways[i] === 'out' ? [player, deck] : [deck, player];
      move(
        card,
        [
          { translate: px(from), scale: 0.7, opacity: 1 },
          { translate: px(to), scale: 0.8, opacity: 1, rotate: '180deg' },
        ],
        { duration: 420, delay: i * 130, easing: 'ease', fill: 'forwards' },
      );
    }
  });
  return (
    <div ref={all}>
      {ways.map((way, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: each goes its way once
        <div key={i} data-way={way} className={s.card} style={{ width: size }}>
          <div className={s.middle}>
            <CrewCard who={null} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Fire and sparks around a place. */
export function Blast({
  at: { x, y },
  stage: { width, height },
}: {
  at: Point;
  stage: StageSize;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const calm = useReducedMotionSafe();
  useEffect(() => {
    const pen = canvas.current?.getContext('2d');
    if (calm || pen == null) return;
    const far = width < 640 ? 270 : 520;
    const glow = width < 640 ? 90 : 170;
    const bits = Array.from({ length: 90 }, () => {
      const way = Math.random() * Math.PI * 2;
      const speed = Math.random() ** 1.6 * far;
      return {
        x: Math.cos(way) * speed,
        y: Math.sin(way) * speed - 60,
        size: 1 + Math.random() * 3.4,
        hue: 8 + Math.random() * 38,
      };
    });
    const start = performance.now();
    let next = 0;
    const draw = (now: number) => {
      const part = Math.max(0, now - start) / PACE.blast;
      pen.clearRect(0, 0, width, height);
      if (part >= 1) return;
      pen.globalCompositeOperation = 'lighter';
      const r = glow * (0.3 + part * 1.2);
      const fire = pen.createRadialGradient(x, y, 0, x, y, r);
      fire.addColorStop(0, `rgba(255,225,170,${1 - part})`);
      fire.addColorStop(0.35, `rgba(255,110,50,${(1 - part) * 0.75})`);
      fire.addColorStop(1, 'rgba(255,40,40,0)');
      pen.fillStyle = fire;
      pen.fillRect(x - r, y - r, r * 2, r * 2);
      const out = 1 - (1 - part) ** 3;
      for (const bit of bits) {
        pen.fillStyle = `hsla(${bit.hue},100%,${72 - part * 25}%,${1 - part})`;
        pen.beginPath();
        pen.arc(
          x + bit.x * out,
          y + bit.y * out + 130 * part * part,
          bit.size * (1 - part * 0.6),
          0,
          Math.PI * 2,
        );
        pen.fill();
      }
      next = requestAnimationFrame(draw);
    };
    next = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(next);
  }, [calm, x, y, width, height]);
  return <canvas ref={canvas} width={width} height={height} className={s.blast} />;
}
