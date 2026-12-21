import type { Owl as OwlParts } from '@mh-tabletop/platform';

/**
 * Each colour as body, wings and belly, in order of hue: an owl moved off a
 * colour someone already has gets one near the one its player chose.
 */
export const OWL_COLOURS = [
  ['#c0603f', '#8a3f27', '#f2d6cb'],
  ['#d69a45', '#9c6a22', '#f4e2c0'],
  ['#c7a877', '#937648', '#f1e7d3'],
  ['#8fa64e', '#647a2e', '#e4ebcf'],
  ['#4fae7f', '#2f7d57', '#d3eedf'],
  ['#3f97a6', '#256b77', '#cfe9ec'],
  ['#6a82c2', '#465c95', '#dde3f4'],
  ['#8b74c9', '#5f4c96', '#e3dcf4'],
  ['#9a5f96', '#6e3f6b', '#e6cfe2'],
  ['#d9849a', '#a8596f', '#f6dde4'],
] as const;

const CREAM = '#f4ead3';
const INK = '#0f2a24';
const GOLD = '#e8b04a';
const HAT = '#6b4426';
const RED = '#c2453a';
const KNOT = '#8f2c24';

interface Shape {
  d: string;
  fill: string;
  stroke?: string;
  width?: number;
}

const n = (v: number) => Math.round(v * 100) / 100;

/** A circle as a path. */
const circle = (cx: number, cy: number, r: number) =>
  `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;

const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${n(cx - rx)} ${n(cy)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0Z`;

const line = (d: string, stroke: string, width: number): Shape => ({
  d,
  fill: 'none',
  stroke,
  width,
});

/** Where the eyes sit, and how big they are. */
const EYE = { left: 24, right: 40, y: 25, r: 8.5 };

/** The ear tufts: pointed, rounded, tall, or none. */
function tufts(kind: number, fill: string): Shape[] {
  const tip = { x: 14, y: 6, k: 0.6 };
  const points =
    kind === 0
      ? [
          [0, 0],
          [15, 9],
          [5, 16],
        ]
      : kind === 2
        ? [
            [3, -6],
            [14, 11],
            [1, 15],
          ]
        : null;
  return [false, true].flatMap((right): Shape[] => {
    const x = (dx: number) => {
      const v = tip.x + dx * tip.k;
      return right ? 64 - v : v;
    };
    if (points !== null) {
      const d = `M${points.map(([dx = 0, dy = 0]) => `${n(x(dx))} ${n(tip.y + dy * tip.k)}`).join(' L')}Z`;
      return [{ d, fill }];
    }
    if (kind === 1) return [{ d: circle(x(6), tip.y + 7 * tip.k, 6.5 * tip.k), fill }];
    return [];
  });
}

/** The eyes: wide open, sleepy, looking aside, or winking. */
function eyes(kind: number, skin: string): Shape[] {
  const { left, right, y, r } = EYE;
  const shapes: Shape[] = [
    { d: circle(left, y, r), fill: CREAM },
    { d: circle(right, y, r), fill: CREAM },
  ];
  const pupil = (x: number, dy = 0) => {
    shapes.push({ d: circle(x, y + dy, r * 0.44), fill: INK });
    shapes.push({ d: circle(x + r * 0.16, y - r * 0.14 + dy, r * 0.12), fill: CREAM });
  };
  if (kind === 0) {
    pupil(left + r * 0.12);
    pupil(right - r * 0.12);
  } else if (kind === 2) {
    pupil(left + r * 0.4);
    pupil(right + r * 0.4);
  } else if (kind === 1) {
    for (const x of [left, right]) {
      pupil(x, r * 0.3);
      shapes.push({
        d: `M${n(x - r)} ${n(y + 0.5)}a${n(r)} ${n(r)} 0 0 1 ${n(2 * r)} 0Z`,
        fill: skin,
      });
      shapes.push(
        line(`M${n(x - r * 0.92)} ${n(y + 0.5)}h${n(r * 1.84)}`, INK, r * 0.16),
      );
    }
  } else {
    pupil(left + r * 0.12);
    shapes.push({ d: circle(right, y, r), fill: skin });
    shapes.push(
      line(
        `M${n(right - r * 0.6)} ${n(y)}q${n(r * 0.6)} ${n(r * 0.55)} ${n(r * 1.2)} 0`,
        INK,
        r * 0.2,
      ),
    );
  }
  return shapes;
}

/** The extra: nothing, a cowboy hat, spectacles, a bow tie, a flower, or a bandana. */
function extra(kind: number): Shape[] {
  const k = 0.72;
  const top = 8;
  const neck = 37;
  const { left, right, y, r } = EYE;
  switch (kind) {
    case 1:
      return [
        { d: ellipse(32, top + 1, 21 * k, 4.2 * k), fill: HAT },
        {
          d: `M${n(32 - 12 * k)} ${n(top + 1)} C${n(32 - 12 * k)} ${n(top - 11 * k)} ${n(32 + 12 * k)} ${n(top - 11 * k)} ${n(32 + 12 * k)} ${n(top + 1)}Z`,
          fill: HAT,
        },
        {
          d: `M${n(32 - 11.6 * k)} ${n(top - 2.4 * k)}h${n(23.2 * k)}v${n(2.4 * k)}h${n(-23.2 * k)}Z`,
          fill: GOLD,
        },
      ];
    case 2:
      return [
        line(circle(left, y, r * 1.14), GOLD, 2.2 * k),
        line(circle(right, y, r * 1.14), GOLD, 2.2 * k),
        line(`M${n(left + r * 1.14)} ${y}H${n(right - r * 1.14)}`, GOLD, 2.2 * k),
      ];
    case 3:
      return [
        {
          d: `M32 ${neck} L${n(32 - 8 * k)} ${n(neck - 5 * k)} L${n(32 - 8 * k)} ${n(neck + 5 * k)}Z M32 ${neck} L${n(32 + 8 * k)} ${n(neck - 5 * k)} L${n(32 + 8 * k)} ${n(neck + 5 * k)}Z`,
          fill: RED,
        },
        { d: circle(32, neck, 2.4 * k), fill: KNOT },
      ];
    case 4: {
      const fx = right + r * 0.9;
      const fy = top + 3 * k;
      const petals = Array.from({ length: 5 }, (_, i): Shape => {
        const turn = (i / 5) * Math.PI * 2 - Math.PI / 2;
        return {
          d: circle(
            fx + Math.cos(turn) * 3.4 * k,
            fy + Math.sin(turn) * 3.4 * k,
            2.7 * k,
          ),
          fill: '#f6dde4',
        };
      });
      return [...petals, { d: circle(fx, fy, 2.1 * k), fill: GOLD }];
    }
    case 5: {
      const at = neck - 1;
      return [
        {
          d: `M${n(32 - 17 * k)} ${n(at - 3 * k)} Q32 ${n(at + 6 * k)} ${n(32 + 17 * k)} ${n(at - 3 * k)} L32 ${n(at + 11 * k)}Z`,
          fill: RED,
        },
        { d: circle(32 - 4 * k, at + 3 * k, 1.1 * k), fill: CREAM },
        { d: circle(32 + 4 * k, at + 3 * k, 1.1 * k), fill: CREAM },
      ];
    }
    default:
      return [];
  }
}

function shapesOf(owl: OwlParts): Shape[] {
  const [body, wings, belly] = OWL_COLOURS[owl.colour] ?? OWL_COLOURS[0];
  return [
    ...tufts(owl.tufts, body),
    {
      d: 'M32 7C50 7 56 24 56 40C56 54 46 61 32 61C18 61 8 54 8 40C8 24 14 7 32 7Z',
      fill: body,
    },
    {
      d: 'M9 36C4 45 8 56 17 58C14 50 14 42 9 36Z M55 36C60 45 56 56 47 58C50 50 50 42 55 36Z',
      fill: wings,
    },
    { d: ellipse(32, 47, 13, 12), fill: belly },
    line('M25 44l3 2.5 3-2.5 M33 44l3 2.5 3-2.5 M29 50.5l3 2.5 3-2.5', wings, 1.6),
    line('M26 61h5 M33 61h5', GOLD, 2.6),
    ...eyes(owl.eyes, body),
    { d: 'M29.5 31h5L32 36Z', fill: GOLD },
    ...extra(owl.extra),
  ];
}

/** Someone's owl, from its parts. A picture only: whatever shows it says whose it is. */
export function Owl({ owl, className }: { owl: OwlParts; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      {shapesOf(owl).map(({ d, fill, stroke, width }) => (
        <path
          // No two shapes of an owl have the same outline in the same colour.
          key={`${d} ${fill}`}
          d={d}
          fill={fill}
          stroke={stroke ?? 'none'}
          strokeWidth={width ?? 0}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
