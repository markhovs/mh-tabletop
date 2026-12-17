import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';

import { measureStage } from './stage';

/** A 400×300 frame with a stage filling it, and whatever the frame draws over it. */
async function frame(over: React.ReactNode) {
  const screen = await render(
    <div data-testid="frame" style={{ position: 'relative', width: 400, height: 300 }}>
      <main
        data-testid="stage"
        style={{ position: 'absolute', inset: 0, ['--og-u' as string]: '20px' }}
      />
      {over}
    </div>,
  );
  return measureStage(
    screen.getByTestId('frame').element(),
    screen.getByTestId('stage').element(),
  );
}

const at = (style: React.CSSProperties) => ({ position: 'absolute', ...style }) as const;

describe('measuring the stage', () => {
  it('measures how far each edge of the frame reaches in', async () => {
    const m = await frame(
      <>
        <header
          data-frame-edge="top"
          style={at({ top: 0, left: 0, right: 0, height: 40 })}
        />
        <footer
          data-frame-edge="bottom"
          style={at({ bottom: 0, left: 0, right: 0, height: 70.4 })}
        />
        <ul
          data-frame-edge="left"
          style={at({ top: 50, left: 10, width: 100, height: 100 })}
        />
        <aside
          data-frame-edge="right"
          style={at({ top: 0, right: 0, width: 30, height: 10 })}
        />
      </>,
    );
    expect(m.stage).toEqual({ width: 400, height: 300, unit: 20, piece: 1 });
    expect(m.insets).toEqual({ top: 40, right: 30, bottom: 70, left: 110 });
  });

  it('takes the furthest reach when two things mark the same edge', async () => {
    const m = await frame(
      <>
        <div
          data-frame-edge="bottom"
          style={at({ bottom: 0, right: 0, width: 50, height: 90 })}
        />
        <div
          data-frame-edge="bottom"
          style={at({ bottom: 0, left: 0, width: 50, height: 60 })}
        />
      </>,
    );
    expect(m.insets.bottom).toBe(90);
  });

  it('ignores an edge that takes no space', async () => {
    const m = await frame(
      <div data-frame-edge="top" style={at({ top: 100, width: 0, height: 0 })} />,
    );
    expect(m.insets.top).toBe(0);
  });

  it('finds each seat at the centre of its anchor', async () => {
    const m = await frame(
      <>
        <span
          data-seat-anchor="seat_a"
          style={at({ top: 10, left: 20, width: 40, height: 40 })}
        />
        <span
          data-seat-anchor="seat_b"
          style={at({ top: 200, left: 300, width: 41, height: 41 })}
        />
      </>,
    );
    expect(m.seats).toMatchObject({
      seat_a: { x: 40, y: 30 },
      seat_b: { x: 321, y: 221 },
    });
  });

  it('finds the whole area a seat covers', async () => {
    const m = await frame(
      <div data-seat="seat_a" style={at({ top: 10, left: 20, width: 120, height: 90 })}>
        <span
          data-seat-anchor="seat_a"
          style={at({ top: 0, left: 40, width: 40, height: 40 })}
        />
      </div>,
    );
    expect(m.seats.seat_a).toEqual({
      x: 80,
      y: 30,
      area: { x: 20, y: 10, width: 120, height: 90 },
    });
  });
});
