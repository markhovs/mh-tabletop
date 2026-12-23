/** Dust, gold and fire in the air, on a canvas over the hall. */
export type Spark = 'dust' | 'gold' | 'fire';

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  /** From 1 down to 0. */
  life: number;
  fade: number;
  pull: number;
  colour: string;
}

const spread = (by: number) => (Math.random() - 0.5) * by;

const MAKE: Record<Spark, (x: number, y: number) => Bit> = {
  dust: (x, y) => ({
    x: x + spread(190),
    y,
    vx: spread(1),
    vy: Math.random() * 1.6,
    size: 1 + Math.random() * 2.6,
    life: 1,
    fade: 0.018,
    pull: 0.05,
    colour: '168,162,134',
  }),
  gold: (x, y) => {
    const way = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 5;
    return {
      x,
      y,
      vx: Math.cos(way) * speed,
      vy: Math.sin(way) * speed - 2.6,
      size: 1 + Math.random() * 2.6,
      life: 1,
      fade: 0.011,
      pull: 0.07,
      colour: '255,214,110',
    };
  },
  fire: (x, y) => ({
    x: x + spread(120),
    y: y + 60,
    vx: spread(2),
    vy: -2 - Math.random() * 4.5,
    size: 1 + Math.random() * 2.8,
    life: 1,
    fade: 0.011,
    pull: -0.02,
    colour: '255,120,40',
  }),
};

/** How long one step of the sparks takes, in ms: they move alike on every screen. */
const STEP = 1000 / 60;

const flying = new WeakMap<HTMLCanvasElement, Bit[]>();

function fly(canvas: HTMLCanvasElement, before: number) {
  requestAnimationFrame((now) => {
    const pen = canvas.getContext('2d');
    if (pen === null || !canvas.isConnected) {
      flying.delete(canvas);
      return;
    }
    const steps = Math.min(4, (now - before) / STEP);
    const bits = (flying.get(canvas) ?? []).filter((bit) => {
      bit.life -= bit.fade * steps;
      return bit.life > 0;
    });
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.globalCompositeOperation = 'lighter';
    for (const bit of bits) {
      bit.x += bit.vx * steps;
      bit.y += bit.vy * steps;
      bit.vy += bit.pull * steps;
      pen.fillStyle = `rgba(${bit.colour},${bit.life})`;
      pen.beginPath();
      pen.arc(bit.x, bit.y, bit.size, 0, Math.PI * 2);
      pen.fill();
    }
    if (bits.length === 0) {
      flying.delete(canvas);
      return;
    }
    flying.set(canvas, bits);
    fly(canvas, now);
  });
}

/** Lets `count` sparks fly from a place on the stage. */
export function burst(
  canvas: HTMLCanvasElement | null,
  kind: Spark,
  { x, y }: { x: number; y: number },
  count: number,
) {
  if (canvas === null) return;
  const bits = Array.from({ length: count }, () => MAKE[kind](x, y));
  const already = flying.get(canvas);
  if (already !== undefined) {
    already.push(...bits);
    return;
  }
  flying.set(canvas, bits);
  fly(canvas, performance.now());
}
