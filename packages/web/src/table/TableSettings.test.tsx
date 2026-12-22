import { DEFAULT_SETTINGS, type RoomSettings } from '@mh-tabletop/platform';
import type { Refusal } from '@mh-tabletop/ui';
import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { gameEntry } from '../games';
import { lobbyView, playingView } from '../test/fixtures';
import { TableSettings } from './TableSettings';

const entry = gameEntry('sandbox');
if (entry === undefined) throw new Error('the sandbox is a game');

const show = (view = lobbyView(), connected = true) => {
  const send = vi.fn();
  return {
    send,
    rendered: render(
      <TableSettings
        view={view}
        entry={entry}
        connected={connected}
        refusal={null}
        send={send}
      />,
    ),
  };
};
const finished = playingView({ phase: 'finished', turn: null });

describe('TableSettings', () => {
  it.each([lobbyView(), finished])('are the host’s to change ($phase)', async (view) => {
    const { send, rendered } = show(view);
    const screen = await rendered;
    await screen.getByRole('combobox', { name: 'Rounds' }).selectOptions('5');
    expect(send).toHaveBeenLastCalledWith({
      t: 'settings',
      settings: { ...DEFAULT_SETTINGS, options: { rounds: 5 } },
    });
    await screen.getByRole('switch', { name: 'Friends can watch' }).click();
    expect(send).toHaveBeenLastCalledWith({
      t: 'settings',
      settings: { ...DEFAULT_SETTINGS, options: { rounds: 5 }, watching: false },
    });
  });

  it('forget a change the room turned down', async () => {
    const send = vi.fn();
    const settings = (refusal: Refusal | null) => (
      <TableSettings
        view={lobbyView()}
        entry={entry}
        connected
        refusal={refusal}
        send={send}
      />
    );
    const screen = await render(settings(null));
    const rounds = screen.getByRole('combobox', { name: 'Rounds' });
    await rounds.selectOptions('5');
    await expect.element(rounds).toHaveValue('5');
    await screen.rerender(settings({ code: 'illegal', message: 'No.' }));
    await expect.element(rounds).toHaveValue('3');
  });

  it('forget a change that may be lost, but not a password half typed, when the connection goes', async () => {
    const settings = (connected: boolean) => (
      <TableSettings
        view={lobbyView()}
        entry={entry}
        connected={connected}
        refusal={null}
        send={() => {}}
      />
    );
    const screen = await render(settings(true));
    const rounds = screen.getByRole('combobox', { name: 'Rounds' });
    await rounds.selectOptions('5');
    await screen.getByRole('button', { name: 'Set a password' }).click();
    const password = screen.getByRole('textbox', { name: 'New table password' });
    await userEvent.fill(password, 'open ses');
    await screen.rerender(settings(false));
    await expect.element(rounds).toHaveValue('3');
    await screen.rerender(settings(true));
    await expect.element(rounds).toHaveValue('3');
    await expect.element(password).toHaveValue('open ses');
  });

  it('follow the room once it has the change', async () => {
    const send = vi.fn();
    const settings = (chosen: RoomSettings) => (
      <TableSettings
        view={lobbyView({ settings: chosen })}
        entry={entry}
        connected
        refusal={null}
        send={send}
      />
    );
    const five = { ...DEFAULT_SETTINGS, options: { rounds: 5 } };
    const screen = await render(settings(DEFAULT_SETTINGS));
    const rounds = screen.getByRole('combobox', { name: 'Rounds' });
    await rounds.selectOptions('5');
    await screen.rerender(settings(five));
    await screen.rerender(settings({ ...five, options: { rounds: 1 } }));
    await expect.element(rounds).toHaveValue('1');
  });

  it.each([
    ['to everyone else', lobbyView({ you: 'seat_ben', password: true })],
    ['during a game', playingView({ password: true })],
  ])('only read out %s', async (_when, view) => {
    const screen = await show(view).rendered;
    for (const line of ['Rounds: 3', 'Watching: Allowed', 'Table password: On']) {
      await expect.element(screen.getByText(line)).toBeVisible();
    }
    await expect.element(screen.getByRole('combobox')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button')).not.toBeInTheDocument();
  });

  it('sets a password only once it is whole', async () => {
    const { send, rendered } = show();
    const screen = await rendered;
    await screen.getByRole('button', { name: 'Set a password' }).click();
    const field = screen.getByRole('textbox', { name: 'New table password' });
    await expect.element(field).toHaveFocus();
    await userEvent.fill(field, 'abc');
    await expect.element(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(send).not.toHaveBeenCalled();
    await userEvent.fill(field, ' open sesame ');
    await userEvent.keyboard('{Enter}');
    expect(send).toHaveBeenCalledExactlyOnceWith({
      t: 'password',
      password: 'open sesame',
    });
    await expect.element(field).not.toBeInTheDocument();
  });

  it('can leave the password as it was', async () => {
    const { send, rendered } = show();
    const screen = await rendered;
    await screen.getByRole('button', { name: 'Set a password' }).click();
    await screen.getByRole('button', { name: 'Cancel' }).click();
    await expect
      .element(screen.getByRole('button', { name: 'Set a password' }))
      .toHaveFocus();
    expect(send).not.toHaveBeenCalled();
  });

  it('changes a password, or turns it off', async () => {
    const { send, rendered } = show(lobbyView({ password: true }));
    const screen = await rendered;
    await screen.getByRole('button', { name: 'Turn off' }).click();
    expect(send).toHaveBeenLastCalledWith({ t: 'password', password: null });
    await screen.getByRole('button', { name: 'Change' }).click();
    await userEvent.fill(
      screen.getByRole('textbox', { name: 'New table password' }),
      'new one',
    );
    await screen.getByRole('button', { name: 'Save' }).click();
    expect(send).toHaveBeenLastCalledWith({ t: 'password', password: 'new one' });
  });

  it('holds back while the room is out of reach', async () => {
    const screen = await show(lobbyView(), false).rendered;
    await expect
      .element(screen.getByRole('button', { name: 'Set a password' }))
      .toBeDisabled();
    await expect
      .element(screen.getByRole('switch', { name: 'Friends can watch' }))
      .toBeDisabled();
  });
});
