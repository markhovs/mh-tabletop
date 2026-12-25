import { useScript } from '@mh-tabletop/ui';
import { useEffect, useRef } from 'react';

import s from './scene.module.css';
import { GUST, gustWay, type Point } from './storm';

/** How many strands the wind has, and of how many pieces each. */
const STRANDS = { count: 22, parts: 18 };
/** How often a strand winds around the way, in radians for all of it. */
const WINDS = 34;
const COLOURS = ['#b0aaff', '#eceeff', '#eceeff'] as const;
/** The wind is soft: it needs no more dots than this, however sharp the screen. */
const SHARP = { most: 1.5, dots: 2_500_000 };

function draw(
  pen: CanvasRenderingContext2D,
  way: (k: number) => Point,
  k: number,
  wide: number,
) {
  const fade = Math.min(1, k * 8, (1.05 - k) * 5);
  if (fade <= 0) return;
  pen.lineCap = 'round';
  for (let i = 0; i < STRANDS.count; i++) {
    const out = wide * (0.35 + ((i * 7) % 10) / 14);
    const long = 0.17 + ((i * 3) % 7) * 0.016;
    pen.strokeStyle = COLOURS[i % 3] ?? COLOURS[0];
    let last: Point | null = null;
    for (let j = 0; j <= STRANDS.parts; j++) {
      const back = j / STRANDS.parts;
      const at = k - back * long - (i % 5) * 0.008;
      if (at < 0) break;
      const [x, y] = way(at);
      const [nx, ny] = way(at + 0.012);
      const far = Math.hypot(nx - x, ny - y) || 1;
      const [dx, dy] = [(nx - x) / far, (ny - y) / far];
      const turn = i * 2.399 + at * WINDS;
      const side = Math.sin(turn) * out * (1 + back * 0.5);
      const along = Math.cos(turn) * out * 0.4;
      const point: Point = [x - dy * side + dx * along, y + dx * side + dy * along];
      if (last !== null) {
        const light = (1 - back) * 0.95 * fade * (0.55 + 0.45 * Math.cos(turn));
        pen.globalAlpha = Math.max(0, light);
        pen.lineWidth = (1 - back) * (i % 4 === 0 ? 6.5 : 3.4) + 0.4;
        pen.beginPath();
        pen.moveTo(...last);
        pen.lineTo(...point);
        pen.stroke();
      }
      last = point;
    }
  }
}

/** A gust out of the storm tears a good out of someone's hand and whirls it to another. */
export function Gust({
  storm,
  from,
  to,
  art,
  lasts,
}: {
  storm: Point;
  from: Point;
  to: Point;
  art: string;
  /** In ms. */
  lasts: number;
}) {
  const wind = useRef<HTMLCanvasElement>(null);
  const good = useRef<HTMLImageElement>(null);
  useScript(({ move }) => {
    const canvas = wind.current;
    if (canvas === null) return;
    const { clientWidth: width, clientHeight: height } = canvas;
    const way = gustWay(storm, from, to, { width, height });
    const { tears, lands } = GUST;
    const frames = Array.from({ length: 31 }, (_, i): Keyframe => {
      const k = i / 30;
      const [x, y] = way(tears + (lands - tears) * k);
      const sways = Math.sin(k * 21) * (1 - k) * 12;
      const big = 0.75 + Math.sin(k * Math.PI) * 0.6;
      const turn = (1 - k) ** 1.6 * 720;
      return {
        opacity: 1,
        transform: `translate(${x}px, ${y + sways}px) perspective(300px) rotateZ(${sways * 2.5}deg) rotateY(${turn}deg) scale(${big})`,
      };
    });
    move(good.current, frames, {
      delay: lasts * tears,
      duration: lasts * (lands - tears),
    });
  });
  const latest = useRef({ storm, from, to, lasts });
  useEffect(() => {
    const canvas = wind.current;
    const pen = canvas?.getContext('2d') ?? null;
    if (canvas === null || pen === null) return;
    const { storm, from, to, lasts } = latest.current;
    const { clientWidth: width, clientHeight: height } = canvas;
    const enough = Math.sqrt(SHARP.dots / (width * height));
    const sharp = Math.min(SHARP.most, devicePixelRatio, enough);
    canvas.width = width * sharp;
    canvas.height = height * sharp;
    pen.scale(sharp, sharp);
    const way = gustWay(storm, from, to, { width, height });
    const wide = Math.min(width, height) < 500 ? 26 : 38;
    const began = performance.now();
    let next = 0;
    const blow = () => {
      const k = (performance.now() - began) / lasts;
      pen.clearRect(0, 0, width, height);
      if (k > 1.05) return;
      draw(pen, way, k, wide);
      next = requestAnimationFrame(blow);
    };
    blow();
    return () => cancelAnimationFrame(next);
  }, []);
  return (
    <>
      <canvas ref={wind} data-place="gust" className={s.wind} />
      <img ref={good} src={art} alt="" className={s.flying} />
    </>
  );
}
