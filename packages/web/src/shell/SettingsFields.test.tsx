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

it('reads it out to everyone else', async () => {
  const settings = { ...DEFAULT_SETTINGS, options: { jokers: false } };
  const screen = await render(
    <SettingsSummary settings={settings} options={options} password={false} />,
  );
  await expect.element(screen.getByText('Play with jokers: Off')).toBeVisible();
});
