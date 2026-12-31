import { DEFAULT_SETTINGS, type GameOption } from '@mh-tabletop/platform';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { gameEntry } from '../games';
import { SettingsFields, SettingsSummary } from './SettingsFields';

const options = [
  { key: 'jokers', label: 'Play with jokers', kind: 'toggle', default: true },
] as const satisfies readonly GameOption[];

it('switches a game’s on/off option', async () => {
  const onChange = vi.fn();
  const screen = await render(
    <SettingsFields
      settings={DEFAULT_SETTINGS}
      onChange={onChange}
      timers
      options={options}
    />,
  );
  const jokers = screen.getByRole('switch', { name: 'Play with jokers' });
  await expect.element(jokers).toBeChecked();
  await jokers.click();
  expect(onChange).toHaveBeenCalledWith({
    ...DEFAULT_SETTINGS,
    options: { jokers: false },
  });
});

it('explains the options that have a hint', async () => {
  const hinted = [
    { ...options[0], hint: 'Two of them are wild.' },
    {
      key: 'hand',
      label: 'Hand',
      hint: 'How many cards you hold.',
      kind: 'choice',
      choices: [{ value: 5, label: 'Five' }],
      default: 5,
    },
  ] as const satisfies readonly GameOption[];
  const screen = await render(
    <SettingsFields
      settings={DEFAULT_SETTINGS}
      onChange={() => {}}
      timers
      options={hinted}
    />,
  );
  await expect
    .element(screen.getByRole('switch', { name: 'Play with jokers' }))
    .toHaveAccessibleDescription('Two of them are wild.');
  await expect
    .element(screen.getByRole('combobox', { name: 'Hand' }))
    .toHaveAccessibleDescription('How many cards you hold.');
  await expect.element(screen.getByText('Two of them are wild.')).toBeVisible();
});

it('reads it out to everyone else', async () => {
  const settings = { ...DEFAULT_SETTINGS, options: { jokers: false } };
  const screen = await render(
    <SettingsSummary settings={settings} options={options} password={false} />,
  );
  await expect.element(screen.getByText('Play with jokers: Off')).toBeVisible();
});

it('keeps the table’s settings apart from the game’s', async () => {
  const screen = await render(
    <SettingsFields
      settings={DEFAULT_SETTINGS}
      onChange={() => {}}
      timers
      options={options}
    >
      <p>A password</p>
    </SettingsFields>,
  );
  const table = screen.getByRole('group', { name: 'Table' });
  const game = screen.getByRole('group', { name: 'Game' });
  await expect.element(table.getByText('A password')).toBeVisible();
  await expect
    .element(table.getByRole('switch', { name: 'Friends can watch' }))
    .toBeVisible();
  await expect
    .element(game.getByRole('switch', { name: 'Play with jokers' }))
    .toBeVisible();
});

it('has no game settings for a game without any', async () => {
  const screen = await render(
    <SettingsFields
      settings={DEFAULT_SETTINGS}
      onChange={() => {}}
      timers
      options={[]}
    />,
  );
  await expect.element(screen.getByRole('group', { name: 'Table' })).toBeVisible();
  await expect
    .element(screen.getByRole('group', { name: 'Game' }))
    .not.toBeInTheDocument();
});

it('switches an option from its hint too', async () => {
  const onChange = vi.fn();
  const screen = await render(
    <SettingsFields
      settings={DEFAULT_SETTINGS}
      onChange={onChange}
      timers
      options={[{ ...options[0], hint: 'Two of them are wild.' }]}
    />,
  );
  await screen.getByText('Two of them are wild.').click();
  expect(onChange).toHaveBeenCalledExactlyOnceWith({
    ...DEFAULT_SETTINGS,
    options: { jokers: false },
  });
});

describe('a game with settings of its own', () => {
  const skyfolk = gameEntry('skyfolk');
  if (skyfolk?.settings === undefined) throw new Error('Skyfolk has its own settings');

  it('shows them above the table’s', async () => {
    const onChange = vi.fn();
    const screen = await render(
      <SettingsFields
        settings={DEFAULT_SETTINGS}
        onChange={onChange}
        timers
        options={skyfolk.options}
        own={skyfolk.settings}
      />,
    );
    await screen.getByRole('switch', { name: 'Skyfarers' }).click();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      ...DEFAULT_SETTINGS,
      options: { map: 'shores' },
    });
    const groups = [...screen.container.querySelectorAll('legend')].map(
      (legend) => legend.textContent,
    );
    expect(groups.indexOf('Expansions')).toBe(0);
    expect(groups).toContain('Table');
    expect(groups).not.toContain('Game');
  });

  it('reads them out to everyone else', async () => {
    const screen = await render(
      <SettingsSummary
        settings={{ ...DEFAULT_SETTINGS, options: { map: 'fog' } }}
        options={skyfolk.options}
        own={skyfolk.settings}
        players={4}
        password={false}
      />,
    );
    await expect.element(screen.getByText('Cloud Islands')).toBeVisible();
    await expect.element(screen.getByText('Turn timer: Off')).toBeVisible();
  });

  it('falls back to the plain ones when they can’t be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const own = () => Promise.reject(new Error('offline'));
    const screen = await render(
      <>
        <SettingsFields
          settings={DEFAULT_SETTINGS}
          onChange={() => {}}
          timers
          options={skyfolk.options}
          own={own}
        />
        <SettingsSummary
          settings={DEFAULT_SETTINGS}
          options={skyfolk.options}
          own={own}
          players={3}
          password={false}
        />
      </>,
    );
    await expect
      .element(screen.getByRole('combobox', { name: 'Skyfarers' }))
      .toBeVisible();
    await expect.element(screen.getByText('Skyfarers: None')).toBeVisible();
    vi.restoreAllMocks();
  });
});
