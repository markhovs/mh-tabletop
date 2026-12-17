/**
 * Plays one sandbox game, and a rematch, with three players against a running
 * room server (`npm run dev:server`), using only what each player is sent.
 * Fails if any message reaches a player carrying another player's hand or
 * seat secret.
 *
 *   npm run smoke                      # against http://localhost:8787
 *   SMOKE_URL=https://… npm run smoke  # against another server
 */

import type { SandboxView } from '@mh-tabletop/game-sandbox';
import type {
  ClientMessage,
  PROTOCOL_VERSION,
  RoomView,
  ServerMessage,
} from '@mh-tabletop/platform';

// Node runs this file as is, so it imports platform types only. Typed as the
// platform's constant, this stops type-checking the day the protocol moves on.
const VERSION: typeof PROTOCOL_VERSION = 3;

const SERVER = process.env.SMOKE_URL ?? 'http://localhost:8787';
const ORIGIN = process.env.SMOKE_ORIGIN ?? 'http://localhost:5173';
const NAMES = ['Ana', 'Ben', 'Cy'];

interface Player {
  name: string;
  ws: WebSocket;
  seatId: string;
  secret: string;
  view: RoomView<SandboxView> | null;
  /** Messages received and not yet consumed. */
  inbox: ServerMessage[];
  /** Every message ever received, for the leak check. */
  log: ServerMessage[];
  /** How much of `log` the leak check has read. */
  checked: number;
  wake: (() => void) | null;
}

function fail(message: string): never {
  throw new Error(message);
}

async function open(): Promise<Player> {
  const url = `${SERVER.replace(/^http/, 'ws')}/rooms/${code}/ws`;
  const ws = new WebSocket(url, { headers: { Origin: ORIGIN } });
  const player: Player = {
    name: '',
    ws,
    seatId: '',
    secret: '',
    view: null,
    inbox: [],
    log: [],
    checked: 0,
    wake: null,
  };
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data)) as ServerMessage;
    player.inbox.push(msg);
    player.log.push(msg);
    player.wake?.();
  });
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => resolve(), { once: true });
    ws.addEventListener('error', () => reject(new Error(`cannot connect to ${url}`)), {
      once: true,
    });
  });
  return player;
}

/** Waits for the player's next message, failing after five seconds. */
async function next(player: Player): Promise<ServerMessage> {
  const deadline = Date.now() + 5_000;
  while (player.inbox.length === 0) {
    const left = deadline - Date.now();
    if (left <= 0) fail(`${player.name} heard nothing for 5 s`);
    await new Promise<void>((resolve) => {
      player.wake = resolve;
      setTimeout(resolve, left);
    });
    player.wake = null;
  }
  const msg = player.inbox.shift() as ServerMessage;
  if (msg.t === 'error') fail(`${player.name} got ${msg.code}: ${msg.message}`);
  if (msg.t === 'room') player.view = msg.view as RoomView<SandboxView>;
  return msg;
}

function send(player: Player, msg: ClientMessage) {
  player.ws.send(JSON.stringify(msg));
}

/** Every player receives exactly one new view of the room. */
async function everyoneSeesTheRoom() {
  for (const p of players) {
    const msg = await next(p);
    if (msg.t !== 'room') fail(`${p.name} expected the room, got ${msg.t}`);
  }
  checkLeaks();
}

/** Whole-token match, so a card id inside a longer identifier is not a false alarm. */
const contains = (text: string, token: string) =>
  new RegExp(`(?<![A-Za-z0-9_-])${token}(?![A-Za-z0-9_-])`).test(text);

/** No player's latest messages name another player's secret or a card in their hand. */
function checkLeaks() {
  for (const p of players) {
    const text = JSON.stringify(p.log.slice(p.checked));
    p.checked = p.log.length;
    for (const other of players) {
      if (other === p) continue;
      const hand = other.view?.game?.hand ?? [];
      for (const token of [other.secret, ...hand]) {
        if (contains(text, token)) fail(`${p.name} was sent ${other.name}'s ${token}`);
      }
    }
  }
}

async function playToTheEnd() {
  for (let moves = 0; ; moves++) {
    if (moves > 500) fail('the game did not finish');
    const view = players[0]?.view;
    if (view?.phase === 'finished') return view;
    const active = players.find((p) => p.seatId === view?.game?.active);
    if (active === undefined) fail('nobody is active');
    const hand = active.view?.game?.hand ?? [];
    const choice = Math.floor(Math.random() * (hand.length + 1));
    const card = hand[choice];
    send(active, {
      t: 'intent',
      intent: card ? { type: 'play', card } : { type: 'pass' },
    });
    await everyoneSeesTheRoom();
  }
}

const created = await fetch(`${SERVER}/rooms`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
  body: JSON.stringify({ gameId: 'sandbox', hostName: NAMES[0] }),
}).catch(() => fail(`no server at ${SERVER}; start it with npm run dev:server`));
if (created.status !== 201) fail(`creating a room answered ${created.status}`);
const { code, seatSecret } = (await created.json()) as {
  code: string;
  seatSecret: string;
};
console.log(`room ${code}`);

const players: Player[] = [];
for (const [i, name] of NAMES.entries()) {
  const player = await open();
  player.name = name;
  send(
    player,
    i === 0
      ? { t: 'rejoin', v: VERSION, page: 'test-page', seatSecret }
      : { t: 'join', v: VERSION, page: 'test-page', name },
  );
  const welcome = await next(player);
  if (welcome.t !== 'welcome') fail(`${name} expected a welcome, got ${welcome.t}`);
  player.seatId = welcome.seatId;
  player.secret = welcome.seatSecret;
  players.push(player);
  await everyoneSeesTheRoom();
}
console.log(`seated ${players.map((p) => p.name).join(', ')}`);

for (const p of players) {
  send(p, { t: 'ready', ready: true });
  await everyoneSeesTheRoom();
}
const host = players[0] as Player;
send(host, { t: 'start' });
await everyoneSeesTheRoom();

for (const round of ['game', 'rematch']) {
  const end = await playToTheEnd();
  const winners = end.result?.winners ?? [];
  const names = players.filter((p) => winners.includes(p.seatId)).map((p) => p.name);
  console.log(`${round} over: ${names.join(' and ')} won`);
  if (round === 'game') {
    send(host, { t: 'rematch' });
    await everyoneSeesTheRoom();
  }
}

const total = players.reduce((n, p) => n + p.log.length, 0);
for (const p of players) p.ws.close(1000);
console.log(`ok: ${total} messages, none carried another player's secret or hand`);
