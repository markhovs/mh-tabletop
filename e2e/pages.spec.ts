import { expect } from '@playwright/test';

import { expectNoProblems, test } from './players';

test('every page opens at its own address, also without a browser’s hints', async ({
  page,
  request,
}) => {
  for (const path of ['/', '/play', '/new/sandbox', '/nowhere']) {
    // As older browsers and link previews ask for a page.
    const plain = await request.get(path, { headers: { 'Sec-Fetch-Mode': '' } });
    expect(plain.status(), path).toBe(200);
    expect(await plain.text(), path).toContain('<div id="root">');
  }
  await page.goto('/nowhere');
  await expect(page.getByRole('heading', { name: 'Nothing here' })).toBeVisible();
  await page.goto('/play#ZZZZ2345');
  await expect(
    page.getByRole('heading', { name: 'This table has closed' }),
  ).toBeVisible();
});

test('the home page shows a picture where it is shared, and a table link does not', async ({
  request,
}) => {
  // Chat apps read the page as it is sent, without running it.
  const shared = async (path: string) =>
    (await request.get(path, { headers: { 'Sec-Fetch-Mode': '' } })).text();
  const picture = /<meta property="og:image" content="([^"]*)"/.exec(await shared('/'));
  // They need the whole address, which is the real site's.
  const { origin, pathname } = new URL(picture?.[1] ?? '');
  expect(origin).toBe('https://games.markhovs.com');
  expect((await request.get(pathname)).headers()['content-type']).toBe('image/jpeg');

  const table = await shared('/play');
  expect(table).toContain('<title>OwlGames</title>');
  expect(table).not.toMatch(/og:|twitter:|name="description"/);
});

test('a missing file is missing, not a page', async ({ request }) => {
  for (const path of ['/assets/index-gone.js', '/wp-login.php', '/rooms/nope']) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test('files that never change are kept, and pages carry their security headers', async ({
  page,
  request,
}) => {
  const response = await page.goto('/');
  const headers = response?.headers() ?? {};
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  // Search engines are welcome at the real address; see `_headers` for the others.
  expect(headers['x-robots-tag']).toBeUndefined();
  const script = await page.locator('script[type=module]').first().getAttribute('src');
  const file = await request.get(script ?? '');
  expect(file.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
  for (const icon of [
    '/favicon.svg',
    '/favicon.ico',
    '/apple-touch-icon.png',
    '/robots.txt',
  ]) {
    expect((await request.get(icon)).status(), icon).toBe(200);
  }
});

test('the rooms answer only this app’s own pages', async ({ request, baseURL }) => {
  const create = (origin: string) =>
    request.post('/rooms', {
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      data: { gameId: 'sandbox', hostName: 'Ana' },
    });
  expect((await create('https://evil.example')).status()).toBe(403);
  expect((await create(new URL(baseURL ?? '').origin)).status()).toBe(201);
});

test('the home page runs without anything going wrong', async ({ device }) => {
  const visitor = await device('Visitor');
  await visitor.page.goto('/');
  await expect(visitor.page.getByRole('link', { name: /Shootout/ })).toBeVisible();
  // For development and these tests, at its own address.
  await expect(visitor.page.getByRole('link', { name: /Sandbox/ })).toHaveCount(0);
  await visitor.page.getByRole('link', { name: /Shootout/ }).click();
  await expect(visitor.page.getByRole('button', { name: 'Create table' })).toBeVisible();
  expectNoProblems([visitor]);
});
