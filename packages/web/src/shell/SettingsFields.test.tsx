import { DEFAULT_SETTINGS, type GameOption } from '@mh-tabletop/platform';
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';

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
  const jokers = screen.getByRole('checkbox', { name: 'Play with jokers' });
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
    .element(screen.getByRole('checkbox', { name: 'Play with jokers' }))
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
