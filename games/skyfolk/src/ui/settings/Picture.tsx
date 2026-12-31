import { createRng } from '@mh-tabletop/platform';

import { type How, layBoard, layMap } from '../../board';
import { firstFlight } from '../../first-flight';
import { cornerOf, edgeOf, hexOf } from '../../land';
import {
  type Chart,
  chartOf,
  cornerAt,
  landOf,
  mapFor,
  placeOf,
  planOf,
} from '../../maps';
import type { Garden, Good } from '../../types';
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

type Example = Pick<ReturnType<typeof layMap>, 'board' | 'gifts' | 'villages'>;

/** The homes that raiders hold, or where the wonders stand. */
function marksOf({ map }: Example['board']) {
  const plan = planOf(map);
  if (map === undefined || plan === null) return [];
  const land = chartOf(map).land;
  return [
    ...(plan.raids?.crews ?? []).map(({ roost }) => ({
      raided: true,
      ...cornerOf(land, cornerAt(map, roost)),
    })),
    ...Object.values(plan.wonders?.sites ?? {}).map((site) => ({
      raided: false,
      ...hexOf(land, placeOf(map, site)),
    })),
  ];
}

/** An island or a map laid that way: an example, for the game lays its own. */
function example(chart: Chart | null, how: How, players: number): Example {
  const rng = createRng('example');
  if (chart !== null) return layMap(rng, mapFor(chart, players), how);
  return {
    board:
      how === 'first'
        ? firstFlight(players).board
        : layBoard(rng, how === 'balanced', players),
  };
}

const SIXTH = Math.PI / 3;
const HEXAGON = Array.from({ length: 6 }, (_, i) => {
  const turn = SIXTH * (i + 0.5);
  return `${(Math.cos(turn) * 0.94).toFixed(3)},${(Math.sin(turn) * 0.94).toFixed(3)}`;
}).join(' ');

/** Lanterns, cards and harbours off the coasts, and a kite for each village. */
function Finds({ board, gifts = {}, villages = {} }: Example) {
  const land = landOf(board);
  const middle = (all: readonly { x: number; y: number }[]) => ({
    x: (all.reduce((sum, { x }) => sum + x, 0) / all.length) * (Math.sqrt(3) / 2),
    y: all.reduce((sum, { y }) => sum + y, 0) / all.length / 2,
  });
  return (
    <>
      {Object.entries(gifts).map(([name, { kind }]) => {
        const edge = Number(name);
        const { x, y } = middle(edgeOf(land, edge).ends.map((at) => cornerOf(land, at)));
        return kind === 'card' ? (
          <rect
            key={edge}
            x={x - 0.17}
            y={y - 0.24}
            width=".34"
            height=".48"
            rx=".07"
            fill="#7a4fb0"
            stroke="#ffe27a"
            strokeWidth=".08"
          />
        ) : (
          <circle
            key={edge}
            cx={x}
            cy={y}
            r=".24"
            fill={kind === 'lantern' ? '#ffb02e' : '#fff0d6'}
            stroke={kind === 'lantern' ? '#fff6cf' : '#a8623f'}
            strokeWidth=".09"
          />
        );
      })}
      {marksOf(board).map((mark) => {
        const { x, y } = middle([mark]);
        return mark.raided ? (
          <path
            key={`${x} ${y}`}
            d="M-.42.3V-.3L-.2-.02 0-.5.2-.02.42-.3V.3z"
            transform={`translate(${x} ${y})`}
            fill="#33283c"
            stroke="#ff6a5a"
            strokeWidth=".1"
          />
        ) : (
          <path
            key={`${x} ${y}`}
            d="M-.4.42V-.12L0-.5.4-.12V.42H.14V.12a.14.14 0 0 0-.28 0v.3z"
            transform={`translate(${x} ${y})`}
            fill="#fff6cf"
            stroke="#a8623f"
            strokeWidth=".08"
          />
        );
      })}
      {Object.keys(villages).map((name) => {
        const { x, y } = middle([cornerOf(land, Number(name))]);
        return (
          <path
            key={name}
            d="M0-.62L.44-.1 0 .52-.44-.1z"
            transform={`translate(${x} ${y})`}
            fill="#ff7a59"
            stroke="#fff6cf"
            strokeWidth=".1"
          />
        );
      })}
    </>
  );
}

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
  const all = example(chart, how, players);
  const { board } = all;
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
      <Finds {...all} />
    </svg>
  );
}
