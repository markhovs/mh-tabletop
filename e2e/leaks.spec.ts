import { expect, type Page } from '@playwright/test';

import { hostTable, join, move, playToTheEnd, start, test } from './players';

interface Heard {
  /** Every message the table sent, as it arrived. */
  raw: string[];
  /** The player's own hand after each step of the room, by the step's time. */
  hands: Map<number, string[]>;
}

function listen(page: Page): Heard {
  const heard: Heard = { raw: [], hands: new Map() };
  page.on('websocket', (socket) => {
    socket.on('framereceived', ({ payload }) => {
      if (typeof payload !== 'string' || payload === 'pong') return;
      heard.raw.push(payload);
      const msg = JSON.parse(payload) as {
        t: string;
        now?: number;
        view?: { game?: { hand?: string[] } | null };
      };
      const hand = msg.view?.game?.hand;
      if (msg.t === 'room' && msg.now !== undefined && hand !== undefined) {
        heard.hands.set(msg.now, hand);
      }
    });
  });
  return heard;
}

/** What one step of the room told someone else, by the step's time. */
function stepsOf(heard: Heard): Map<number, string> {
  const steps = new Map<number, string>();
  for (const text of heard.raw) {
    const msg = JSON.parse(text) as { t: string; now?: number };
    if (msg.t === 'room' && msg.now !== undefined) steps.set(msg.now, text);
  }
  return steps;
}

const seatSecrets = (page: Page) =>
  page.evaluate(
    () =>
      Object.values(localStorage)
        .join(' ')
        .match(/[\w-]{43}/g) ?? [],
  );

test('nobody is sent another player’s cards or seat secret', async ({ device }) => {
  const ana = await device('Ana');
  const ben = await device('Ben');
  const wim = await device('Wim');
  const heard = { Ana: listen(ana.page), Ben: listen(ben.page), Wim: listen(wim.page) };
  const link = await hostTable(ana);
  await join(ben, link);
  await wim.page.goto(link);
  await wim.page.getByRole('textbox', { name: 'Your name' }).fill('Wim');
  await wim.page.getByRole('button', { name: 'Just watch' }).click();
  await start([ana, ben]);
  for (let i = 0; i < 6; i++) await move([ana, ben]);
  await playToTheEnd([ana, ben]);

  let compared = 0;
  for (const [player, others] of [
    ['Ana', ['Ben', 'Wim']],
    ['Ben', ['Ana', 'Wim']],
  ] as const) {
    for (const [now, hand] of heard[player].hands) {
      for (const other of others) {
        const told = stepsOf(heard[other]).get(now);
        if (told === undefined) continue;
        compared++;
        for (const card of hand) {
          expect(
            told.includes(`"${card}"`),
            `${other} was sent ${player}’s ${card}`,
          ).toBe(false);
        }
      }
    }
  }
  expect(compared).toBeGreaterThan(20);

  const secrets = { Ana: await seatSecrets(ana.page), Ben: await seatSecrets(ben.page) };
  expect(secrets.Ana).toHaveLength(1);
  expect(secrets.Ben).toHaveLength(1);
  const everything = (name: keyof typeof heard) => heard[name].raw.join('\n');
  for (const secret of secrets.Ana) {
    expect(everything('Ben')).not.toContain(secret);
    expect(everything('Wim')).not.toContain(secret);
  }
  for (const secret of secrets.Ben) {
    expect(everything('Ana')).not.toContain(secret);
    expect(everything('Wim')).not.toContain(secret);
  }
});
