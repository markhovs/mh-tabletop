import { expect } from '@playwright/test';

import {
  expectNoProblems,
  hand,
  hostTable,
  join,
  PHONE,
  start,
  TABLET,
  test,
} from './players';

test('a password lets in only those who know it, and only asks when there is one', async ({
  device,
}) => {
  const ana = await device('Ana');
  const ben = await device('Ben', PHONE);
  const link = await hostTable(ana, { password: 'owl-42' });

  await ben.page.goto(link);
  await ben.page.getByRole('textbox', { name: 'Your name' }).fill('Ben');
  await ben.page.getByRole('textbox', { name: 'Table password' }).fill('owl-41');
  await ben.page.getByRole('button', { name: 'Join' }).click();
  await expect(ben.page.getByRole('alert')).toHaveText(
    'That isn’t the table’s password.',
  );

  // The host turns it off: the open join page follows, keeping the name.
  await ana.page.getByRole('button', { name: 'Turn off' }).click();
  await expect(ben.page.getByRole('textbox', { name: 'Table password' })).toBeHidden();
  await expect(ben.page.getByRole('textbox', { name: 'Your name' })).toHaveValue('Ben');
  await ben.page.getByRole('button', { name: 'Join' }).click();
  await expect(ben.page.getByRole('list', { name: 'Players' })).toBeVisible();
  expectNoProblems([ana]);
});

test('someone watches, chats, and takes the seat of a removed player', async ({
  device,
}) => {
  const ana = await device('Ana');
  const ben = await device('Ben', PHONE);
  const cy = await device('Cy', PHONE);
  const wim = await device('Wim', TABLET);
  const link = await hostTable(ana);
  await join(ben, link);
  await join(cy, link);
  await wim.page.goto(link);
  await wim.page.getByRole('textbox', { name: 'Your name' }).fill('Wim');
  await wim.page.getByRole('button', { name: 'Just watch' }).click();
  await expect(wim.page.getByText('You’re watching')).toBeVisible();
  await start([ana, ben, cy]);
  await expect(wim.page.getByRole('main', { name: 'Table' })).toBeVisible();
  await expect(hand(wim.page)).toBeHidden();

  await wim.page.getByRole('button', { name: /^Chat/ }).click();
  await wim.page.getByRole('dialog').getByRole('textbox').fill('nice move');
  await wim.page.keyboard.press('Enter');
  await wim.page.getByRole('button', { name: 'Close' }).click();
  await ben.page.getByRole('button', { name: /^Chat/ }).click();
  await expect(ben.page.getByRole('dialog').getByRole('listitem')).toContainText(
    /Wim\s*watching\s*nice move/,
  );
  await ben.page.getByRole('button', { name: 'Close' }).click();

  await ana.page.getByRole('button', { name: '1 watching' }).click();
  await ana.page.getByRole('button', { name: 'Remove Cy' }).click();
  await ana.page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(cy.page.getByText('The host removed you.')).toBeVisible();
  await ana.page.getByRole('button', { name: 'Close' }).click();

  await wim.page.getByRole('button', { name: 'Take Cy’s seat' }).click();
  await expect(ana.page.getByText('Wim wants to take Cy’s seat')).toBeVisible();
  // A tap that lands too soon after a question appears is ignored on purpose.
  await ana.page.waitForTimeout(700);
  await ana.page.getByRole('button', { name: 'Allow' }).click();
  await expect(hand(wim.page)).toBeVisible();
  expectNoProblems([ana, ben, cy, wim]);
});
