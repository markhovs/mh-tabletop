import { createRng } from '@mh-tabletop/platform';

import { type How, layBoard, layMap } from '../../board';
import { firstFlight } from '../../first-flight';
import { type Chart, landOf, mapFor } from '../../maps';
import type { Board, Garden, Good } from '../../types';
import styles from './settings.module.css';

const TINTS: Record<Good, string> = {
  0: '#ee92b8',
  1: '#d5842f',
  2: '#a6cfae',
  3: '#efc93f',
  4: '#86c4de',
};
const HOLLOW = '#57505f';
const GOLDEN = '#ffe27a';

const tintOf = ({ kind, good }: Garden) =>
  kind === 'golden' ? GOLDEN : good === null ? HOLLOW : TINTS[good];

/** An island or a map laid that way: an example, for the game lays its own. */
function example(chart: Chart | null, how: How, players: number): Board {
  const rng = createRng('example');
  if (chart !== null) return layMap(rng, mapFor(chart, players), how).board;
  return how === 'first'
    ? firstFlight(players).board
    : layBoard(rng, how === 'balanced', players);
}

const SIXTH = Math.PI / 3;
const HEXAGON = Array.from({ length: 6 }, (_, i) => {
  const turn = SIXTH * (i + 0.5);
  return `${(Math.cos(turn) * 0.94).toFixed(3)},${(Math.sin(turn) * 0.94).toFixed(3)}`;
}).join(' ');

/** Where the gardens lie, and what grows there. */
export function Picture({
  chart,
  how,
  players,
}: {
  chart: Chart | null;
  how: How;
  players: number;
}) {
  const board = example(chart, how, players);
  const { hexes } = landOf(board);
  const drawn = board.gardens.flatMap((garden, i) => {
    const hex = hexes[i];
    if (hex === undefined || garden.kind === 'sky' || garden.kind === 'edge') return [];
    return [{ garden, id: i, x: (hex.x * Math.sqrt(3)) / 2, y: hex.y / 2 }];
  });
  const xs = drawn.map(({ x }) => x);
  const ys = drawn.map(({ y }) => y);
  const [left, top] = [Math.min(...xs) - 1.1, Math.min(...ys) - 1.1];
  const size = [Math.max(...xs) + 1.1 - left, Math.max(...ys) + 1.1 - top];
  return (
    <svg
      className={styles.picture}
      viewBox={[left, top, ...size].map((n) => n.toFixed(2)).join(' ')}
      aria-hidden="true"
    >
      {drawn.map(({ garden, id, x, y }) =>
        garden.kind === 'clouds' ? (
          <circle key={id} cx={x} cy={y} r=".92" fill="#f4eef6" />
        ) : (
          <polygon
            key={id}
            points={HEXAGON}
            transform={`translate(${x} ${y})`}
            fill={tintOf(garden)}
            stroke={garden.kind === 'golden' ? '#fff6cf' : '#2a1c3a55'}
            strokeWidth={garden.kind === 'golden' ? 0.16 : 0.08}
            strokeLinejoin="round"
          />
        ),
      )}
    </svg>
  );
}
