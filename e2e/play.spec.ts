import { expect } from '@playwright/test';

import {
  expectNoProblems,
  hand,
  hostTable,
  join,
  move,
  PHONE,
  playToTheEnd,
  start,
  TABLET,
  test,
} from './players';

test('friends play a game to the end, the next one with a newcomer, and see the score', async ({
  device,
}) => {
  const ana = await device('Ana');
  const ben = await device('Ben', PHONE);
  const cy = await device('Cy', TABLET);
  const link = await hostTable(ana, { rounds: '1' });
  await join(ben, link);
  await join(cy, link);
  const players = [ana, ben, cy];
  await start(players);

  await playToTheEnd(players);
  const dana = await device('Dana', PHONE);
  await join(dana, link);
  await expect(dana.page.getByText('You’re in the next game.')).toBeVisible();
  await ana.page.getByRole('button', { name: 'Rematch' }).click();
  for (const { page } of [...players, dana]) await expect(hand(page)).toBeVisible();

  // After the second game, everyone sees how everyone has done at this table.
  await playToTheEnd([...players, dana]);
  for (const { page } of [...players, dana]) {
    const score = page.getByRole('table', { name: 'Score at this table' });
    await expect(score.getByRole('row')).toHaveCount(5);
  }
  expectNoProblems([...players, dana]);
});

test('someone who came during a game plays the next one', async ({ device }) => {
  const ana = await device('Ana');
  const ben = await device('Ben', PHONE);
  const cy = await device('Cy', PHONE);
  const link = await hostTable(ana, { rounds: '1' });
  await join(ben, link);
  await start([ana, ben]);

  await cy.page.goto(link);
  await cy.page.getByRole('textbox', { name: 'Your name' }).fill('Cy');
  await cy.page.getByRole('button', { name: 'Watch' }).click();
  await cy.page.getByRole('button', { name: 'Join the next game' }).click();
  await expect(cy.page.getByText('You’re in the next game')).toBeVisible();

  // Seated as the game ends: the host needn't wait for them.
  await playToTheEnd([ana, ben]);
  await ana.page.getByRole('button', { name: 'Rematch' }).click();
  for (const { page } of [ana, ben, cy]) await expect(hand(page)).toBeVisible();
  expectNoProblems([ana, ben, cy]);
});

test('a reload keeps the seat and the chat, and a lost connection comes back', async ({
  device,
}) => {
  const ana = await device('Ana');
  const ben = await device('Ben', PHONE);
  await join(ben, await hostTable(ana));
  await start([ana, ben]);

  await ana.page.getByRole('button', { name: /^Chat/ }).click();
  await ana.page.getByRole('dialog').getByRole('textbox').fill('good luck');
  await ana.page.keyboard.press('Enter');
  await ana.page.getByRole('button', { name: 'Close' }).click();
  await expect(ben.page.getByRole('button', { name: 'Chat, 1 unread' })).toBeVisible();

  await ben.page.reload();
  await expect(hand(ben.page)).toBeVisible();
  await ben.page.getByRole('button', { name: /^Chat/ }).click();
  await expect(ben.page.getByRole('dialog').getByText('good luck')).toBeVisible();
  await ben.page.getByRole('button', { name: 'Close' }).click();

  await ben.page.context().setOffline(true);
  await expect(ben.page.getByText('Reconnecting…', { exact: true })).toBeVisible();
  await ben.page.context().setOffline(false);
  await expect(ben.page.getByText('Reconnecting…', { exact: true })).toBeHidden();
  expect(await move([ana, ben])).toBe(true);
  expectNoProblems([ana, ben]);
});
