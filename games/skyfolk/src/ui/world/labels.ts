/** The number of every garden and the trade of every harbour, as signs that face you. */
import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';

import { dots, RATES } from '../../content';
import { GOOD_COLOURS, GOOD_SIGNS } from '../../content/goods';
import type { Good } from '../../types';

const [PAPER, INK, RED] = ['#f0e6cd', '#332a24', '#b93a22'];
export const SIGN_FONT = '700 98px Alegreya, Georgia, serif';

function sign(
  width: number,
  height: number,
  draw: (on: CanvasRenderingContext2D) => void,
): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const on = canvas.getContext('2d');
  if (on === null) throw new Error('no canvas to draw signs on');
  on.textAlign = 'center';
  on.textBaseline = 'middle';
  draw(on);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const material = new SpriteMaterial({
    map: texture,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  material.color.setScalar(1.25);
  return new Sprite(material);
}

const circle = (on: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  on.beginPath();
  on.arc(x, y, r, 0, Math.PI * 2);
};

/** A number with a dot for each way to roll it; the best two are red. */
export function numberSign(number: number): Sprite {
  const made = sign(192, 192, (on) => {
    on.translate(96, 96);
    on.fillStyle = PAPER;
    circle(on, 0, 0, 90);
    on.fill();
    on.strokeStyle = on.fillStyle = dots(number) === 5 ? RED : INK;
    on.lineWidth = 4;
    circle(on, 0, 0, 78);
    on.stroke();
    on.font = SIGN_FONT;
    on.fillText(`${number}`, 0, -9);
    const count = dots(number);
    for (let i = 0; i < count; i++) {
      circle(on, (i - (count - 1) / 2) * 16, 46, 5.5);
      on.fill();
    }
  });
  made.renderOrder = 20;
  return made;
}

/** What a harbour trades, such as 2:1 with its good. */
export function harbourSign(good: Good | null): Sprite {
  const width = good === null ? 144 : 216;
  const made = sign(width, 112, (on) => {
    on.fillStyle = PAPER;
    on.strokeStyle = INK;
    on.lineWidth = 5;
    on.beginPath();
    on.roundRect(5, 5, width - 10, 102, 50);
    on.fill();
    on.stroke();
    on.fillStyle = INK;
    on.font = SIGN_FONT.replace('98', '68');
    on.fillText(`${good === null ? RATES.anyHarbour : RATES.ownHarbour}:1`, 72, 58);
    if (good === null) return;
    on.fillStyle = '#2b2350';
    circle(on, 158, 56, 41);
    on.fill();
    on.translate(127, 25);
    on.scale(2.6, 2.6);
    on.fillStyle = GOOD_COLOURS[good];
    for (const path of GOOD_SIGNS[good]) on.fill(new Path2D(path));
  });
  made.material.color.setScalar(1.2);
  made.scale.set((width / 112) * 0.4, 0.4, 1);
  made.renderOrder = 19;
  return made;
}
