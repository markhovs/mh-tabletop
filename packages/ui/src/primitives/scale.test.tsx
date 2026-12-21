import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { renderUi } from '../test/render';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { Card } from './Card';
import { Hand } from './Hand';

/** A table frame of a given size: everything inside sizes from its one unit. */
function Frame({
  width,
  height,
  children,
}: {
  width: number;
  height: number;
  children: ReactNode;
}) {
  return (
    <div className="og-frame" style={{ width, height }}>
      <div className="og-scale">{children}</div>
    </div>
  );
}

const pieces = (
  <>
    <Avatar owl={{ colour: 0, tufts: 0, eyes: 0, extra: 0 }} name="Ana" />
    <Card label="Seven" face="7" />
    <Button>Pass</Button>
  </>
);

async function measure(frame?: { width: number; height: number }) {
  const screen = await renderUi(
    frame === undefined ? pieces : <Frame {...frame}>{pieces}</Frame>,
  );
  const box = (el: Element) => el.getBoundingClientRect();
  const sizes = {
    avatar: box(screen.getByRole('img', { name: 'Ana' }).element()).width,
    card: box(screen.getByRole('button', { name: 'Seven' }).element()).width,
    button: box(screen.getByRole('button', { name: 'Pass' }).element()).height,
  };
  await screen.unmount();
  return sizes;
}

describe('the fluid scale', () => {
  it('grows the pieces with the table frame', async () => {
    const phone = await measure({ width: 390, height: 844 });
    const monitor = await measure({ width: 1920, height: 1080 });
    expect(monitor.avatar / phone.avatar).toBeGreaterThan(1.25);
    expect(monitor.card / phone.card).toBeGreaterThan(1.25);
    // Within the clamp: never more than 28 px per unit against 16.
    expect(monitor.avatar / phone.avatar).toBeLessThanOrEqual(28 / 16);
  });

  it('keeps every touch target at least 44 px on the smallest frame', async () => {
    const phone = await measure({ width: 390, height: 844 });
    expect(phone.avatar).toBeGreaterThanOrEqual(44);
    expect(phone.button).toBeGreaterThanOrEqual(44);
  });

  it('draws smaller pieces on a short table, but never smaller controls', async () => {
    const tall = await measure({ width: 390, height: 844 });
    const short = await measure({ width: 844, height: 390 });
    expect(short.card / tall.card).toBeCloseTo(0.75, 2);
    expect(short.avatar / tall.avatar).toBeCloseTo(0.75, 2);
    expect(short.card).toBeGreaterThanOrEqual(44);
    expect(short.button).toBeGreaterThanOrEqual(44);
  });

  it('leaves a finger’s width of every card in the hand showing, also on a short table', async () => {
    const cards = ['a', 'b', 'c'].map((id) => ({ id, label: id, face: id }));
    const screen = await renderUi(
      <Frame width={844} height={390}>
        <Hand label="Your hand" cards={cards} onPlay={() => {}} />
      </Frame>,
    );
    const places = screen
      .getByRole('button')
      .elements()
      .map((card) => (card.parentElement ?? card).getBoundingClientRect().left);
    expect((places[1] ?? 0) - (places[0] ?? 0)).toBeGreaterThanOrEqual(44);
  });

  it('leaves pieces outside a frame at their usual size', async () => {
    const plain = await measure();
    expect(plain.avatar).toBe(44);
  });
});
