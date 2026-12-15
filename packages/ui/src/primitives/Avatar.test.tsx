import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';

import { Avatar, avatarHue } from './Avatar';

describe('Avatar', () => {
  it('gives the same seat the same colour, and different seats different ones', () => {
    expect(avatarHue('seat_abc')).toBe(avatarHue('seat_abc'));
    const hues = new Set(['seat_a', 'seat_b', 'seat_c', 'seat_d'].map(avatarHue));
    expect(hues.size).toBeGreaterThan(1);
  });

  it('shows initials and says who is playing, away, or hosting', async () => {
    const screen = await render(
      <>
        <Avatar seatId="seat_a" name="Ana Lee" active host />
        <Avatar seatId="seat_b" name="Ben" away />
      </>,
    );
    await expect
      .element(screen.getByRole('img', { name: 'Ana Lee, playing now, host' }))
      .toHaveTextContent('AL');
    await expect
      .element(screen.getByRole('img', { name: 'Ben, away' }))
      .toHaveTextContent('BE');
  });

  it('is at least 44 px across', async () => {
    const screen = await render(<Avatar seatId="seat_a" name="Ana" />);
    const box = screen
      .getByRole('img', { name: 'Ana' })
      .element()
      .getBoundingClientRect();
    expect(box.width).toBeGreaterThanOrEqual(44);
  });
});
