import type { GameOptions } from '@mh-tabletop/platform';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';

import { Fields } from './Fields';

afterEach(async () => {
  cleanup();
  await page.viewport(414, 896);
});

const changed = vi.fn<(options: GameOptions) => void>();

/** The settings as a host has them: each choice is there at once. */
function Host({
  given = {},
  players = null,
  disabled = false,
}: {
  given?: GameOptions;
  players?: number | null;
  disabled?: boolean;
}) {
  const [options, setOptions] = useState(given);
  return (
    <Fields
      options={options}
      players={players}
      disabled={disabled}
      onChange={(next) => {
        changed(next);
        setOptions(next);
      }}
    />
  );
}

it('shows the maps only with Skyfarers, and remembers the one chosen', async () => {
  const screen = await render(<Host given={{ board: 'balanced' }} />);
  const skyfarers = screen.getByRole('switch', { name: 'Skyfarers' });
  const maps = screen.getByRole('group', { name: 'Map' });
  await expect.element(skyfarers).not.toBeChecked();
  await expect.element(maps).not.toBeInTheDocument();
  await expect.element(screen.getByText('10 points win')).toBeVisible();

  await skyfarers.click();
  expect(changed).toHaveBeenLastCalledWith({ board: 'balanced', map: 'shores' });
  await expect.element(maps.getByRole('radio', { name: 'New shores' })).toBeChecked();
  await expect.element(screen.getByText('14 points win')).toBeVisible();

  await maps.getByRole('radio', { name: 'Cloud islands' }).click();
  expect(changed).toHaveBeenLastCalledWith({ board: 'balanced', map: 'fog' });
  await expect.element(screen.getByText('12 points win')).toBeVisible();

  await skyfarers.click();
  expect(changed).toHaveBeenLastCalledWith({ board: 'balanced', map: 'none' });
  await skyfarers.click();
  expect(changed).toHaveBeenLastCalledWith({ board: 'balanced', map: 'fog' });
});

it('tells what the maps with lanterns and kites are about', async () => {
  const screen = await render(<Host given={{ map: 'lanterns', board: 'first' }} />);
  const maps = screen.getByRole('group', { name: 'Map' });
  await expect.element(maps.getByRole('radio', { name: 'Lost Lanterns' })).toBeChecked();
  await expect.element(screen.getByText('13 points win')).toBeVisible();
  await maps.getByRole('radio', { name: 'The Kitemakers' }).click();
  expect(changed).toHaveBeenLastCalledWith({ board: 'first', map: 'kites' });
  await expect.element(screen.getByText('14 points win')).toBeVisible();
});

it('offers the maps with raiders and wonders, whose gardens stay as drawn', async () => {
  const screen = await render(<Host given={{ map: 'roost', board: 'first' }} />);
  const maps = screen.getByRole('group', { name: 'Map' });
  await expect.element(maps.getByRole('radio', { name: 'Raiders’ Roost' })).toBeChecked();
  await expect.element(screen.getByText(/always as drawn/)).toBeVisible();
  await maps.getByRole('radio', { name: 'Wonders of the Sky' }).click();
  expect(changed).toHaveBeenLastCalledWith({ board: 'first', map: 'wonders' });
  await expect.element(screen.getByText(/always as drawn/)).not.toBeInTheDocument();
});

const layouts = (screen: { container: HTMLElement }) =>
  [...screen.container.querySelectorAll<HTMLInputElement>('[name="layout"]')].map(
    ({ labels, checked }) => `${labels?.[0]?.textContent}${checked ? ' *' : ''}`,
  );

it('offers only the layouts that change something', async () => {
  const screen = await render(<Host given={{ board: 'first' }} players={3} />);
  expect(layouts(screen)).toEqual(['Shuffled', 'Balanced', 'First flight *']);
  await screen.getByRole('switch', { name: 'Skyfarers' }).click();
  await expect
    .poll(() => layouts(screen))
    .toEqual(['Shuffled', 'Balanced', 'As drawn *']);
  await screen.getByRole('radio', { name: 'Unknown sky' }).click();
  await expect.poll(() => layouts(screen)).toEqual(['Shuffled *', 'Balanced']);
});

it('follows how many are at the table', async () => {
  const screen = await render(<Host given={{ map: 'islands' }} players={6} />);
  expect(layouts(screen)).toEqual([]);
  await expect.element(screen.getByText(/always as drawn/)).toBeVisible();
  await expect.element(screen.getByText(/harbours are shuffled/)).toBeVisible();
  await screen.getByRole('radio', { name: 'Cloud islands' }).click();
  await expect.element(screen.getByText(/the clouds hide is shuffled/)).toBeVisible();
});

it('says what more players would change while nobody knows how many there will be', async () => {
  const screen = await render(<Host given={{ map: 'islands' }} />);
  expect(layouts(screen)).toEqual(['Shuffled *', 'Balanced', 'As drawn']);
  await expect.element(screen.getByText(/With five or six players/)).toBeVisible();
  await screen.getByRole('radio', { name: 'Unknown sky' }).click();
  await expect
    .element(screen.getByText(/With five or six players/))
    .not.toBeInTheDocument();
});

it('marks what is chosen in the platform’s colour', async () => {
  const screen = await render(<Host given={{ map: 'fog' }} />);
  const accent = document.createElement('i');
  accent.style.color = 'var(--og-accent)';
  screen.container.append(accent);
  const { color } = getComputedStyle(accent);
  const label = (name: string) => {
    const found = screen.getByRole('radio', { name }).element().closest('label');
    if (found === null) throw new Error(`no label for ${name}`);
    return getComputedStyle(found);
  };
  expect(label('Shuffled').backgroundColor).toBe(color);
  expect(label('Cloud islands').outlineColor).toBe(color);
  expect(label('New shores').outlineStyle).toBe('none');
  const legend = screen.getByText('Expansions').element();
  expect(getComputedStyle(legend).color).toBe(color);
});

it('waits while nothing can be changed', async () => {
  const screen = await render(<Host given={{ map: 'fog' }} disabled />);
  await expect.element(screen.getByRole('switch', { name: 'Skyfarers' })).toBeDisabled();
  for (const radio of screen.getByRole('radio').elements())
    await expect.element(radio).toBeDisabled();
});

it('fits the narrowest phone', async () => {
  await page.viewport(320, 640);
  const screen = await render(
    // Letters as wide as on any phone.
    <div style={{ width: 248, fontFamily: 'Verdana, DejaVu Sans' }}>
      <Host given={{ map: 'desert' }} players={6} />
    </div>,
  );
  await document.fonts.ready;
  expect(screen.container.firstElementChild?.scrollWidth).toBeLessThanOrEqual(248);
});
