import { owlFor } from '@mh-tabletop/platform';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { RoomInfo } from '../room/api';
import { roomInfo } from '../test/fixtures';
import { renderWithRouter } from '../test/router';
import { JoinCard } from './JoinCard';

const OWL = { colour: 5, tufts: 0, eyes: 1, extra: 2 };
const ana = { id: 'seat_ana', name: 'Ana', owl: owlFor('seat_ana'), open: false };
const ben = { id: 'seat_ben', name: 'Ben', owl: owlFor('seat_ben'), open: true };

type Props = Parameters<typeof JoinCard>[0];

/** The card with the state its page keeps for it. */
function Card({
  name = '',
  ...props
}: Partial<Props> & { info: RoomInfo; name?: string }) {
  const [draft, setDraft] = useState({ name, password: '', owl: OWL });
  return (
    <JoinCard
      draft={draft}
      onDraft={setDraft}
      onJoin={() => {}}
      onWatch={() => {}}
      onClaim={() => {}}
      onCancel={() => {}}
      onEnd={() => {}}
      ending={false}
      claiming={null}
      reached
      problem={null}
      {...props}
    />
  );
}

const show = async (
  over: Partial<RoomInfo>,
  props: Partial<Props> & { name?: string } = {},
) =>
  (await renderWithRouter(<Card info={roomInfo({ seats: 3, ...over })} {...props} />))
    .screen;

const playing = { phase: 'playing' as const };
const full = { seats: 8 };

describe('JoinCard', () => {
  describe('at a table everybody left', () => {
    const minutes = (n: number) => n * 60_000;
    const deserted = { ...playing, away: [ana], deserted: minutes(25) };

    it('says for how long, and ends the game on a second press', async () => {
      const onEnd = vi.fn();
      const screen = await show(deserted, { onEnd });
      await expect
        .element(screen.getByText(/nobody has been at the table for 25 minutes/))
        .toBeVisible();
      await expect.element(screen.getByText(/nobody’s cards are shown/)).toBeVisible();
      await screen.getByRole('button', { name: 'End this game' }).click();
      expect(onEnd).not.toHaveBeenCalled();
      await screen.getByRole('button', { name: 'Yes, end it' }).click();
      expect(onEnd).toHaveBeenCalledWith({});
      // The seat can still be asked for.
      await expect
        .element(screen.getByRole('button', { name: 'Ana, offline' }))
        .toBeVisible();
    });

    it('can be left as it is', async () => {
      const onEnd = vi.fn();
      const screen = await show(deserted, { onEnd });
      await screen.getByRole('button', { name: 'End this game' }).click();
      await screen.getByRole('button', { name: 'Keep it' }).click();
      const again = screen.getByRole('button', { name: 'End this game' });
      await expect.element(again).toHaveFocus();
      expect(onEnd).not.toHaveBeenCalled();
    });

    it.each([
      [59, '59 minutes'],
      [60, '1 hour'],
      [150, '2 hours'],
      [3 * 24 * 60, '3 days'],
    ])('counts %i minutes as %s', async (n, text) => {
      const screen = await show({ ...deserted, deserted: minutes(n) });
      await expect.element(screen.getByText(new RegExp(`for ${text}\\.`))).toBeVisible();
    });

    it('needs the table’s password', async () => {
      const onEnd = vi.fn();
      const screen = await show({ ...deserted, password: true }, { onEnd });
      const button = screen.getByRole('button', { name: 'End this game' });
      await expect.element(button).toBeDisabled();
      await userEvent.fill(
        screen.getByRole('textbox', { name: 'Table password' }),
        'open sesame',
      );
      await button.click();
      await screen.getByRole('button', { name: 'Yes, end it' }).click();
      expect(onEnd).toHaveBeenCalledWith({ password: 'open sesame' });
    });

    it('promises a seat only where there is one', async () => {
      const screen = await show({ ...deserted, ...full });
      await expect.element(screen.getByText(/nobody’s cards are shown/)).toBeVisible();
      await expect.element(screen.getByText(/Then you can/)).not.toBeInTheDocument();
    });

    it('waits for the answer', async () => {
      const screen = await show(deserted, { ending: true });
      await expect
        .element(screen.getByRole('button', { name: 'Yes, end it' }))
        .toHaveAttribute('aria-busy', 'true');
    });

    it('is not offered while someone may be there', async () => {
      const screen = await show({ ...deserted, deserted: null });
      await expect.element(screen.getByText(/already started/)).toBeVisible();
      await expect
        .element(screen.getByRole('button', { name: 'End this game' }))
        .not.toBeInTheDocument();
    });
  });

  it('previews the table: the game and how many seats are taken', async () => {
    const screen = await show({});
    await expect
      .element(screen.getByRole('heading', { name: 'Join a Sandbox table' }))
      .toBeVisible();
    await expect.element(screen.getByText('3 of 8 seats taken')).toBeVisible();
  });

  it('joins under a visible name', async () => {
    const onJoin = vi.fn();
    const screen = await show({}, { onJoin, name: 'Ana' });
    const name = screen.getByRole('textbox', { name: 'Your name' });
    await expect.element(name).toHaveValue('Ana');
    await userEvent.fill(name, '   ');
    await expect.element(screen.getByRole('button', { name: 'Join' })).toBeDisabled();
    await expect
      .element(screen.getByRole('button', { name: 'Just watch' }))
      .toBeDisabled();
    await userEvent.fill(name, ' Cleo ');
    await screen.getByRole('button', { name: 'Join' }).click();
    expect(onJoin).toHaveBeenCalledWith({ name: 'Cleo', owl: OWL });
  });

  it('joins as the owl shown, which can be shuffled first', async () => {
    const onJoin = vi.fn();
    const screen = await show({}, { onJoin, name: 'Ana' });
    const owl = screen.getByRole('img', { name: 'Your owl' });
    await expect.element(owl).toBeVisible();
    const before = owl.element().innerHTML;
    await screen.getByRole('button', { name: 'Shuffle your owl' }).click();
    await expect.poll(() => owl.element().innerHTML).not.toBe(before);
    await screen.getByRole('button', { name: 'Join' }).click();
    const chosen = onJoin.mock.lastCall?.[0]?.owl;
    expect(chosen).toBeDefined();
    expect(chosen).not.toEqual(OWL);
  });

  it('brings no owl to watch with', async () => {
    const screen = await show({ ...playing, seats: 2 }, { name: 'Wim' });
    await expect.element(screen.getByRole('button', { name: 'Watch' })).toBeVisible();
    await expect
      .element(screen.getByRole('img', { name: 'Your owl' }))
      .not.toBeInTheDocument();
  });

  it.each(['lobby', 'finished'] as const)(
    'offers a seat first and watching second (%s)',
    async (phase) => {
      const onWatch = vi.fn();
      const screen = await show({ phase }, { onWatch, name: 'Wim' });
      await expect.element(screen.getByRole('button', { name: 'Join' })).toBeVisible();
      await screen.getByRole('button', { name: 'Just watch' }).click();
      expect(onWatch).toHaveBeenCalledWith({ name: 'Wim' });
    },
  );

  it('offers no watching where the host doesn’t want it', async () => {
    const screen = await show({ watching: false });
    await expect.element(screen.getByRole('button', { name: 'Join' })).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: /watch/i }))
      .not.toBeInTheDocument();
  });

  it('offers to watch when the table is full', async () => {
    const onWatch = vi.fn();
    const screen = await show(full, { onWatch, name: 'Wim' });
    await expect.element(screen.getByText('This table is full.')).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: 'Join' }))
      .not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Watch', exact: true }).click();
    expect(onWatch).toHaveBeenCalledWith({ name: 'Wim' });
  });

  it.each([
    ['there is a way in', {}],
    ['there is none', { ...full, watching: false }],
  ])('leads back home from the top of the page when %s', async (_, info) => {
    const screen = await show(info);
    await expect
      .element(screen.getByRole('link', { name: 'OwlGames', exact: true }))
      .toHaveAttribute('href', '/');
  });

  it('only says so when the table is full and can’t be watched', async () => {
    const screen = await show({ ...full, watching: false });
    await expect.element(screen.getByText('This table is full.')).toBeVisible();
    await expect.element(screen.getByRole('textbox')).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole('link', { name: 'Back to OwlGames' }))
      .toBeVisible();
  });

  it('offers to watch a game under way, and says when there is a seat', async () => {
    const onWatch = vi.fn();
    const screen = await show(playing, { onWatch, name: 'Wim' });
    await expect
      .element(screen.getByText(/You can sit down when this game ends\./))
      .toBeVisible();
    // Enter does what the main button does.
    await userEvent.click(screen.getByRole('textbox', { name: 'Your name' }));
    await userEvent.keyboard('{Enter}');
    expect(onWatch).toHaveBeenCalledWith({ name: 'Wim' });
  });

  it('says the game has started when there is nothing else to do', async () => {
    const screen = await show({ ...playing, watching: false });
    await expect
      .element(screen.getByText('This game has already started.'))
      .toBeVisible();
    await expect.element(screen.getByRole('textbox')).not.toBeInTheDocument();
  });

  it('offers a seat nobody sits in, under one’s own name', async () => {
    const onClaim = vi.fn();
    const screen = await show(
      { ...playing, watching: false, away: [ben] },
      { onClaim, name: 'Dana' },
    );
    await screen.getByRole('button', { name: 'Take Ben’s seat' }).click();
    expect(onClaim).toHaveBeenCalledWith(ben, { name: 'Dana', owl: OWL });
    await expect.element(screen.getByText('Pick your seat.')).not.toBeInTheDocument();
  });

  it('shows why the server turned a join down', async () => {
    const problem = { code: 'room_full', message: 'This room is full.' } as const;
    const screen = await show({}, { problem });
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('This room is full.');
  });

  it('offers the seats of players who are away to someone who was playing', async () => {
    const onClaim = vi.fn();
    const screen = await show({ ...playing, away: [ana] }, { onClaim });
    await expect
      .element(screen.getByText('Were you playing? Pick your seat.'))
      .toBeVisible();
    // No name needed: the seat has one.
    await screen.getByRole('button', { name: 'Ana, offline' }).click();
    expect(onClaim).toHaveBeenCalledWith(ana, {});
  });

  it('says how to free a seat that is still open on another device', async () => {
    const screen = await show(playing);
    await expect
      .element(screen.getByText(/Were you playing on another device\?/))
      .toBeVisible();
  });

  it('keeps joining first in the lobby, with the seats of those who are away below', async () => {
    const screen = await show({ away: [ana] });
    await expect.element(screen.getByRole('button', { name: 'Join' })).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: 'Ana, offline' }))
      .toBeVisible();
  });

  it('waits for the table’s answer, and can be called off', async () => {
    const onCancel = vi.fn();
    const screen = await show({ ...playing, away: [ana] }, { claiming: ana, onCancel });
    await expect
      .element(screen.getByText('Waiting for someone at the table to let you in as Ana…'))
      .toHaveAttribute('role', 'status');
    await expect
      .element(screen.getByRole('button', { name: 'Ana, offline' }))
      .not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Cancel' }).click();
    expect(onCancel).toHaveBeenCalled();
  });

  it('waits for the host over a seat nobody sits in', async () => {
    const screen = await show({ ...playing, away: [ben] }, { claiming: ben });
    await expect
      .element(screen.getByText('Waiting for the host to give you Ben’s seat…'))
      .toBeVisible();
  });

  it('doesn’t promise an answer while it can’t reach the table', async () => {
    const screen = await show({}, { claiming: ana, reached: false });
    await expect.element(screen.getByText('Connecting to the table…')).toBeVisible();
    await expect.element(screen.getByText(/Waiting for someone/)).not.toBeInTheDocument();
  });
});

describe('the table password', () => {
  const password = (screen: Awaited<ReturnType<typeof show>>) =>
    screen.getByRole('textbox', { name: 'Table password' });

  it('isn’t mentioned at a table without one', async () => {
    const screen = await show({});
    await expect.element(screen.getByRole('button', { name: 'Join' })).toBeVisible();
    await expect.element(screen.getByText(/password/i)).not.toBeInTheDocument();
  });

  it('goes along with everything that needs it', async () => {
    const onJoin = vi.fn();
    const onWatch = vi.fn();
    const onClaim = vi.fn();
    const screen = await show(
      { password: true, away: [ana] },
      { onJoin, onWatch, onClaim, name: 'Dana' },
    );
    const buttons = ['Join', 'Just watch', 'Ana, offline'].map((name) =>
      screen.getByRole('button', { name }),
    );
    for (const button of buttons) await expect.element(button).toBeDisabled();
    await userEvent.fill(password(screen), 'abc');
    for (const button of buttons) await expect.element(button).toBeDisabled();
    await userEvent.fill(password(screen), ' open sesame ');
    for (const button of buttons) await button.click();
    const as = { name: 'Dana', password: 'open sesame' };
    // A seat comes with an owl; watching doesn't.
    expect(onJoin).toHaveBeenCalledWith({ ...as, owl: OWL });
    expect(onWatch).toHaveBeenCalledWith(as);
    expect(onClaim).toHaveBeenCalledWith(ana, { password: 'open sesame' });
  });

  it('is asked for even when an old seat is all there is to pick', async () => {
    const screen = await show({
      ...playing,
      watching: false,
      password: true,
      away: [ana],
    });
    await expect.element(password(screen)).toBeVisible();
    await expect
      .element(screen.getByRole('textbox', { name: 'Your name' }))
      .not.toBeInTheDocument();
  });

  it('shows what was wrong at the field, ready to try again', async () => {
    const message = 'That isn’t the table’s password.';
    const screen = await show(
      { password: true },
      { problem: { code: 'wrong_password', message } },
    );
    await expect.element(password(screen)).toHaveFocus();
    await expect.element(password(screen)).toHaveAccessibleDescription(message);
    await expect.element(screen.getByRole('alert')).toHaveTextContent(message);
  });

  it('is forgotten, complaint and all, once the host turns it off', async () => {
    const message = 'This table has a password.';
    const screen = await show(
      { password: false },
      { problem: { code: 'needs_password', message } },
    );
    await expect.element(screen.getByRole('button', { name: 'Join' })).toBeVisible();
    await expect.element(screen.getByText(/password/i)).not.toBeInTheDocument();
  });
});
