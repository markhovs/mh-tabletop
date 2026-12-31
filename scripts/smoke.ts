/**
 * Plays against a running server (`npm run dev`), using only what each player
 * is sent: first the sandbox, a game and a rematch, then a table with a
 * password where someone watches, a player is removed and replaced, another
 * reconnects, and one more joins between games, then two whole Shootouts, the
 * second with Cowtown, an Ember Temple, a Mutiny, and last the turns of a few rounds of Skyfolk. Fails if any message
 * reaches someone carrying another player's hand, role, crew or seat secret, or
 * the password.
 *
 *   npm run smoke                      # against http://localhost:5173
 *   SMOKE_URL=https://… npm run smoke  # against another server
 *
 * With SMOKE_VERSION, it first waits until that version answers everywhere
 * it asks: a deploy restarts open tables as it arrives.
 */

import type { MutinyIntent, MutinyView } from '@mh-tabletop/game-mutiny';
import type { SandboxView } from '@mh-tabletop/game-sandbox';
import type { Intent, ShootoutView } from '@mh-tabletop/game-shootout';
import type { SkyfolkIntent, SkyfolkView } from '@mh-tabletop/game-skyfolk';
import type { TempleIntent, TempleView } from '@mh-tabletop/game-temple';
import type {
  ClientMessage,
  ErrorCode,
  PROTOCOL_VERSION,
  RoomSettings,
  RoomView,
  ServerMessage,
} from '@mh-tabletop/platform';

// Node runs this file as is, so it imports platform types only. Typed as the
// platform's constant, this stops type-checking the day the protocol moves on.
const VERSION: typeof PROTOCOL_VERSION = 3;

const SERVER = new URL(process.env.SMOKE_URL ?? 'http://localhost:5173').origin;
const NAMES = ['Ana', 'Ben', 'Cy'];
/** The owl newcomers choose, each in their own colour. */
const OWL = { colour: 0, tufts: 2, eyes: 1, extra: 3 };
const PASSWORD = 'open-sesame';

type GameView = Partial<SandboxView> &
  Partial<Omit<ShootoutView, keyof SandboxView>> &
  Partial<Omit<TempleView, keyof SandboxView | keyof ShootoutView>>;

/** Someone at the table; a watcher has no seat and no secret. */
interface Player {
  name: string;
  ws: WebSocket;
  seatId: string;
  secret: string;
  view: RoomView<GameView> | null;
  /** Messages received and not yet consumed. */
  inbox: ServerMessage[];
  /** Every message ever received, for the leak check. */
  log: ServerMessage[];
  /** How much of `log` the leak check has read. */
  checked: number;
  wake: (() => void) | null;
  /** Why the connection ended, once it has. */
  closed: string | null;
}

function fail(message: string): never {
  throw new Error(message);
}

/** Comes to a table and hears which deploy answers there. */
async function connect(name: string, table: string): Promise<[Player, string]> {
  const url = `${SERVER.replace(/^http/, 'ws')}/rooms/${table}/ws`;
  const ws = new WebSocket(url, { headers: { Origin: SERVER } });
  const player: Player = {
    name,
    ws,
    seatId: '',
    secret: '',
    view: null,
    inbox: [],
    log: [],
    checked: 0,
    wake: null,
    closed: null,
  };
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data)) as ServerMessage;
    player.inbox.push(msg);
    player.log.push(msg);
    player.wake?.();
  });
  ws.addEventListener('close', ({ code, reason }) => {
    player.closed = `${code} ${reason}`.trim();
    player.wake?.();
  });
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => resolve(), { once: true });
    ws.addEventListener('error', () => reject(new Error(`cannot connect to ${url}`)), {
      once: true,
    });
  });
  // Every room says first which deploy answers.
  const greeting = await hear(player);
  if (greeting.t !== 'hello') fail(`${name} was greeted with ${greeting.t}`);
  return [player, greeting.version];
}

async function open(name: string): Promise<Player> {
  const [player, version] = await connect(name, code);
  // After a deploy, it must be the new one.
  const deployed = process.env.SMOKE_VERSION;
  if (deployed !== undefined && version !== deployed) {
    fail(`${name} reached version ${version}, not ${deployed}`);
  }
  return player;
}

/** Waits for the player's next message, failing after five seconds. */
async function hear(player: Player): Promise<ServerMessage> {
  const deadline = Date.now() + 5_000;
  while (player.inbox.length === 0) {
    const left = deadline - Date.now();
    if (player.closed !== null) fail(`${player.name} was cut off: ${player.closed}`);
    if (left <= 0) fail(`${player.name} heard nothing for 5 s`);
    await new Promise<void>((resolve) => {
      player.wake = resolve;
      setTimeout(resolve, left);
    });
    player.wake = null;
  }
  const msg = player.inbox.shift() as ServerMessage;
  if (msg.t === 'room') player.view = msg.view as RoomView<GameView>;
  return msg;
}

/** The player's next message, which must not be an error. */
async function next(player: Player): Promise<ServerMessage> {
  const msg = await hear(player);
  if (msg.t === 'error') fail(`${player.name} got ${msg.code}: ${msg.message}`);
  return msg;
}

/** Waits for the room to turn the player down, for this reason. */
async function refused(player: Player, code: ErrorCode) {
  for (;;) {
    const msg = await hear(player);
    if (msg.t !== 'error') continue;
    if (msg.code !== code) fail(`${player.name} expected ${code}, got ${msg.code}`);
    return;
  }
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

/**
 * Everyone reads all they were sent, once the table has gone quiet and what was
 * awaited has come. A quiet moment alone proves nothing: far from the server,
 * an answer can take longer than the pause.
 */
async function everyoneCatchesUp(awaited: string, come: () => boolean) {
  const deadline = Date.now() + 5_000;
  const heard = () => players.reduce((n, p) => n + p.log.length, 0);
  for (;;) {
    for (let before = -1; before !== heard(); ) {
      before = heard();
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    for (const p of players) while (p.inbox.length > 0) await next(p);
    if (come()) break;
    if (Date.now() > deadline) fail(`${awaited}: not after 5 s`);
  }
  checkLeaks();
}

/** Everyone has heard of the table since `before`, the lengths of their logs then. */
const heardSince = (before: ReadonlyMap<Player, number>) => () =>
  players.every((p) => p.log.slice(before.get(p) ?? 0).some((msg) => msg.t === 'room'));

/** What each player has heard so far, to tell what comes after. */
const logged = () => new Map(players.map((p) => [p, p.log.length]));

/** Whole-token match, so a card id inside a longer identifier is not a false alarm. */
const contains = (text: string, token: string) =>
  new RegExp(`(?<![A-Za-z0-9_-])${token}(?![A-Za-z0-9_-])`).test(text);

/**
 * What a message says that not everyone was shown. A game's own log names cards
 * that everyone saw, and that may be in a hand since; and with some events a
 * card is drawn face up, and then has to be played.
 */
function unseen(msg: ServerMessage): string {
  const game = msg.t === 'room' ? (msg.view.game as Partial<ShootoutView> | null) : null;
  const shown = (card: unknown) =>
    game?.log?.some((entry) => entry.what === 'shows' && entry.card === card) ?? false;
  return JSON.stringify(msg, (key, value: unknown) =>
    key === 'log' || (key === 'must' && shown(value)) ? undefined : value,
  );
}

/** Nobody's latest messages name the password, another player's secret or a card in their hand. */
function checkLeaks() {
  for (const p of players) {
    const text = p.log.slice(p.checked).map(unseen).join();
    p.checked = p.log.length;
    if (contains(text, PASSWORD)) fail(`${p.name} was sent the password`);
    for (const other of players) {
      if (other === p) continue;
      // The station's cards are not known by a name of their own: `checkCrew` has those.
      const hand = (other.view?.game?.hand ?? []).filter((id) => typeof id === 'string');
      for (const token of [other.secret, ...hand]) {
        if (token === '') continue;
        if (contains(text, token)) fail(`${p.name} was sent ${other.name}'s ${token}`);
      }
    }
  }
}

async function playToTheEnd(
  everyoneHears: (before: Map<Player, number>) => Promise<void>,
) {
  for (let moves = 0; ; moves++) {
    if (moves > 500) fail('the game did not finish');
    const view = players[0]?.view;
    if (view?.phase === 'finished') return view;
    const active = players.find((p) => p.seatId === view?.game?.active);
    if (active === undefined) fail('nobody is active');
    const hand = active.view?.game?.hand ?? [];
    const choice = Math.floor(Math.random() * (hand.length + 1));
    const card = hand[choice];
    const before = logged();
    send(active, {
      t: 'intent',
      intent: card ? { type: 'play', card } : { type: 'pass' },
    });
    await everyoneHears(before);
  }
}

/** For a table where more than the room can come: until everyone has heard the move. */
const everyoneHearsTheMove = (before: Map<Player, number>) =>
  everyoneCatchesUp('the move', heardSince(before));

type TableOptions = { gameId?: string; settings?: RoomSettings; password?: string };

/** Opens a table: its code and the host's seat secret. */
async function newTable(
  extra: TableOptions,
): Promise<{ code: string; seatSecret: string }> {
  const created = await fetch(`${SERVER}/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: SERVER },
    body: JSON.stringify({
      gameId: 'sandbox',
      hostName: NAMES[0],
      hostOwl: { ...OWL, colour: 9 },
      ...extra,
    }),
  }).catch(() => fail(`no server at ${SERVER}; start it with npm run dev`));
  if (created.status !== 201) fail(`creating a room answered ${created.status}`);
  return (await created.json()) as { code: string; seatSecret: string };
}

/** Which deploy answers at a table. */
async function versionAt(table: string): Promise<string> {
  const [player, version] = await connect('Probe', table);
  player.ws.close(1000);
  return version;
}

/**
 * Opens the table played next and returns the host's seat secret. While a deploy
 * spreads, a table can still open on the one before it: then another is opened.
 */
async function createRoom(extra: TableOptions = {}): Promise<string> {
  const deployed = process.env.SMOKE_VERSION;
  for (const deadline = Date.now() + 60_000; ; ) {
    const room = await newTable(extra);
    if (deployed === undefined || (await versionAt(room.code)) === deployed) {
      code = room.code;
      console.log(`room ${code}`);
      return room.seatSecret;
    }
    if (Date.now() > deadline) fail(`no new table on version ${deployed} for a minute`);
    console.log(`room ${room.code} is still on another version`);
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
}

/** Comes in with this message and gets a seat. */
async function sit(player: Player, msg: ClientMessage) {
  send(player, msg);
  const welcome = await next(player);
  if (welcome.t !== 'welcome') {
    fail(`${player.name} expected a welcome, got ${welcome.t}`);
  }
  player.seatId = welcome.seatId;
  player.secret = welcome.seatSecret;
  players.push(player);
}

/** True once `answers` has said yes five times in a row; fails after five minutes. */
async function steadily(answers: () => Promise<boolean>, what: string): Promise<void> {
  const deadline = Date.now() + 300_000;
  let inARow = 0;
  while (inARow < 5) {
    if (Date.now() > deadline) fail(`${what} not after five minutes`);
    inARow = (await answers()) ? inARow + 1 : 0;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
}

/**
 * Waits until the server answers with `version`, and then new tables too: a
 * table's code reaches each machine a little after the server's. A new address
 * can take minutes to get its certificate.
 */
async function awaitVersion(version: string): Promise<void> {
  await steadily(async () => {
    const health = await fetch(`${SERVER}/health`, { cache: 'no-store' }).catch(
      () => null,
    );
    const body = health?.ok ? ((await health.json()) as { version?: string }) : {};
    return body.version === version;
  }, `version ${version} live`);
  console.log(`version ${version} is live`);
  await steadily(async () => {
    // A new address may turn the first tables down.
    const table = await newTable({}).catch(() => null);
    if (table === null) return false;
    return (await versionAt(table.code)) === version;
  }, `new tables on version ${version}`);
  console.log('new tables open on it');
}

/** Everyone has a page of their own, as in a browser. */
const hello = (name: string) => ({ v: VERSION, page: `${name}-test-page` });
let code = '';
let players: Player[] = [];

if (process.env.SMOKE_VERSION !== undefined)
  await awaitVersion(process.env.SMOKE_VERSION);

// A game and a rematch. Each step sends everyone exactly one new view.
const anasSecret = await createRoom();
for (const [i, name] of NAMES.entries()) {
  await sit(
    await open(name),
    i === 0
      ? { t: 'rejoin', ...hello(name), seatSecret: anasSecret }
      : { t: 'join', ...hello(name), name, owl: { ...OWL, colour: i } },
  );
  await everyoneSeesTheRoom();
}
console.log(`seated ${players.map((p) => p.name).join(', ')}`);
// Each owl as chosen, and no two in one colour.
const owls = players[0]?.view?.seats.map((s) => s.owl) ?? [];
if (owls.length !== players.length) fail('the room shows no owls');
if (new Set(owls.map((o) => o.colour)).size !== owls.length)
  fail('two owls share a colour');
for (const [i, p] of players.entries()) {
  const owl = players[0]?.view?.seats.find((s) => s.id === p.seatId)?.owl;
  if (i > 0 && JSON.stringify(owl) !== JSON.stringify({ ...OWL, colour: i })) {
    fail(`${p.name} is not the owl they chose`);
  }
}

for (const p of players) {
  send(p, { t: 'ready', ready: true });
  await everyoneSeesTheRoom();
}
const host = players[0] as Player;
send(host, { t: 'start' });
await everyoneSeesTheRoom();

for (const round of ['game', 'rematch']) {
  const end = await playToTheEnd(everyoneSeesTheRoom);
  const winners = end.result?.winners ?? [];
  const names = players.filter((p) => winners.includes(p.seatId)).map((p) => p.name);
  console.log(`${round} over: ${names.join(' and ')} won`);
  if (round === 'game') {
    send(host, { t: 'rematch' });
    await everyoneSeesTheRoom();
  }
}

/** Straight for a result: whoever can hurt someone does, and nobody defends themselves. */
function rashMove(moves: readonly Intent[]): Intent {
  const harm = ['shot', 'gatling', 'duel', 'ambush'];
  const [any = fail('nobody can move')] = moves;
  return (
    moves.find((move) => move.type === 'give-in') ??
    moves.find((move) => move.type === 'play' && harm.includes(kind(move.card))) ??
    moves.find((move) => move.type === 'play' && kind(move.card).startsWith('range')) ??
    any
  );
}
const kind = (card: string) => card.replace(/-\d+$/, '');

/** A little less than the server takes from one player in so much time. */
const LIMIT = { messages: 16, window: 10_000 };
const sent = new Map<Player, number[]>();

async function pace(player: Player): Promise<void> {
  const times = (sent.get(player) ?? []).slice(-LIMIT.messages);
  const [oldest] = times;
  if (times.length === LIMIT.messages && oldest !== undefined) {
    const wait = oldest + LIMIT.window + 250 - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  }
  sent.set(player, [...times, Date.now()]);
}

async function playShootout(): Promise<RoomView<GameView>> {
  for (let moves = 0; moves < 1_000; moves++) {
    const view = players[0]?.view;
    if (view?.phase === 'finished') return view;
    const [active] = view?.turn?.activeSeatIds ?? [];
    const player = players.find((p) => p.seatId === active);
    if (player === undefined) fail('nobody is active');
    // One player can be asked again and again: no faster than the server takes it.
    await pace(player);
    send(player, { t: 'intent', intent: rashMove(player.view?.game?.moves ?? []) });
    await everyoneSeesTheRoom();
  }
  return fail('the shootout did not finish');
}

/** What a player at the temple can do: look, or open a chamber that is still closed. */
function templeMoves({ seatId, view }: Player): TempleIntent[] {
  const { phase, doors = {} } = view?.game ?? {};
  if (phase === 'looking') return [{ type: 'ready' }];
  return Object.entries(doors).flatMap(([of, seen]) =>
    of === seatId
      ? []
      : seen.flatMap((found, door): TempleIntent[] =>
          found === null ? [{ type: 'open', of, door }] : [],
        ),
  );
}

/** Until the end nobody is told a role but their own, and a watcher none. */
function checkRoles() {
  for (const { name, view } of players) {
    if (view?.game == null || view.game.over !== null) continue;
    const { role, ...rest } = view.game;
    if (role === undefined || role === null) fail(`${name} was not told their role`);
    for (const word of ['adventurer', 'guardian'])
      if (contains(JSON.stringify(rest), word)) fail(`${name} was told a role`);
  }
}

async function playTemple(): Promise<RoomView<GameView>> {
  for (let moves = 0; moves < 200; moves++) {
    checkRoles();
    const view = players[0]?.view;
    if (view?.phase === 'finished') return view;
    const [active] = view?.turn?.activeSeatIds ?? [];
    const player = players.find((p) => p.seatId === active);
    if (player === undefined) fail('nobody is active');
    const open = templeMoves(player);
    const intent = open[Math.floor(Math.random() * open.length)];
    if (intent === undefined) fail('nothing is left to open');
    await pace(player);
    send(player, { t: 'intent', intent });
    await everyoneSeesTheRoom();
  }
  return fail('the temple did not end');
}

/** What the station tells someone: nothing like the other games, so it stands apart. */
const stationOf = ({ view }: Player) => view?.game as unknown as MutinyView;

/** Nobody is told of crew that is not theirs, but for those everyone saw leave. */
function checkCrew() {
  for (const p of players) {
    const { cards, drawn, turn, you } = stationOf(p);
    if (drawn !== null && turn !== you) fail(`${p.name} was shown cards from the deck`);
    for (const other of players) {
      const hand = stationOf(other).hand ?? [];
      const known = hand.map(({ who, lost }) => (lost ? who : null));
      if (JSON.stringify(cards[other.seatId]) !== JSON.stringify(known))
        fail(`${p.name} was told who ${other.name} has`);
    }
  }
}

const anyOf = <T>(all: readonly T[]): T =>
  all[Math.floor(Math.random() * all.length)] ?? fail('there is nothing to choose from');

/** One answer to what is asked, as a rash player gives it. */
function stationMove(view: MutinyView): MutinyIntent {
  const {
    question,
    asked: step,
    cells,
    cards,
    you,
    turn,
    play,
    hand,
    players: all,
  } = view;
  const mine = cells[you ?? ''] ?? 0;
  const at = anyOf(all.filter((id) => id !== you && cards[id]?.includes(null)));
  switch (question.kind) {
    case 'act': {
      if (mine >= 7) return { type: 'act', step, act: 'airlock', at };
      if (mine >= 3) return { type: 'act', step, act: 'sabotage', at };
      return { type: 'act', step, act: anyOf(['income', 'supply', 'tax', 'exchange']) };
    }
    case 'claim':
      return anyOf([
        { type: 'pass', step },
        { type: 'challenge', step, of: turn },
      ]);
    case 'block':
      return anyOf([
        { type: 'pass', step },
        {
          type: 'block',
          step,
          who: play?.act === 'supply' ? 'quartermaster' : 'engineer',
        },
      ]);
    case 'doubt': {
      const of = play?.blocks.find(({ by, proved }) => by !== you && !proved)?.by;
      if (of === undefined || Math.random() < 0.5) return { type: 'pass', step };
      return { type: 'challenge', step, of };
    }
    case 'prove': {
      const yes = hand?.some(({ who, lost }) => who === question.who && !lost) ?? false;
      return { type: 'show', step, yes };
    }
    case 'lose':
      return { type: 'lose', step, card: hand?.findIndex(({ lost }) => !lost) ?? 0 };
    case 'exchange': {
      const own = hand?.filter(({ lost }) => !lost) ?? [];
      return { type: 'keep', step, cards: own.map((_, i) => i + 1) };
    }
    default:
      return fail(`nobody can answer “${question.kind}”`);
  }
}

async function playMutiny(): Promise<string> {
  for (let moves = 0; moves < 1_000; moves++) {
    checkCrew();
    const view = players[0]?.view;
    if (view?.phase === 'finished') {
      const winner = players.find((p) => stationOf(p).hand?.some(({ lost }) => !lost));
      return winner?.name ?? fail('nobody is left on the station');
    }
    const [active] = view?.turn?.activeSeatIds ?? [];
    const player = players.find((p) => p.seatId === active);
    if (player === undefined) fail('nobody is active');
    await pace(player);
    send(player, { t: 'intent', intent: stationMove(stationOf(player)) });
    await everyoneSeesTheRoom();
  }
  return fail('the mutiny did not end');
}

const islandOf = ({ view }: Player) => view?.game as unknown as SkyfolkView;
const count = (goods: readonly number[]) => goods.reduce((sum, n) => sum + n, 0);

/** Everyone knows how many goods and cards the others hold, but not which. */
function checkGoods() {
  for (const p of players) {
    const { you, hand, cards, holds, happened } = islandOf(p);
    if (you !== p.seatId) fail(`${p.name} was shown the goods of someone else`);
    const own = holds[p.seatId];
    if (own?.goods !== count(hand ?? []) || own.cards !== cards?.length)
      fail(`${p.name} was told wrong what they hold`);
    for (const what of happened)
      if (
        what.type === 'stolen' &&
        what.by !== you &&
        what.from !== you &&
        what.good !== null
      )
        fail(`${p.name} was told what someone else lost`);
  }
}

/** One move on the island, by whoever is asked. */
function islandMove(view: SkyfolkView): SkyfolkIntent {
  const { step, you, storm, talk, deck } = view;
  const hand = view.hand ?? [0, 0, 0, 0, 0];
  switch (step.kind) {
    case 'board':
      return { type: 'begin' };
    case 'first':
    case 'roll':
      return { type: 'roll' };
    case 'discard': {
      let left = step.owes[you ?? ''] ?? 0;
      const goods = hand.map((held) => {
        const back = Math.min(held, left);
        left -= back;
        return back;
      });
      return { type: 'return', goods: goods as typeof hand };
    }
    case 'storm':
      return { type: 'storm', to: (storm + 1 + Math.floor(Math.random() * 18)) % 19 };
    case 'steal':
      return { type: 'steal', from: anyOf(step.from) };
    case 'act': {
      if (deck > 0 && hand[2] > 0 && hand[3] > 0 && hand[4] > 0) return { type: 'buy' };
      if (talk.offer === null && hand[0] > 0)
        return { type: 'offer', trade: [-1, 0, 1, 0, 0] };
      return { type: 'end' };
    }
    default:
      return fail(`nobody can answer “${step.kind}”`);
  }
}

/** Some rounds on the island: a whole game takes hours. Returns how many turns there were. */
async function playSkyfolk(): Promise<number> {
  for (let moves = 0; moves < 60; moves++) {
    checkGoods();
    const [active] = players[0]?.view?.turn?.activeSeatIds ?? [];
    const player = players.find((p) => p.seatId === active);
    if (player === undefined) fail('nobody is active');
    await pace(player);
    send(player, { t: 'intent', intent: islandMove(islandOf(player)) });
    await everyoneSeesTheRoom();
  }
  const [ana] = players;
  return ana === undefined ? fail('nobody plays') : islandOf(ana).turns;
}

let total = 0;
function leaveTable() {
  total += players.reduce((n, p) => n + p.log.length, 0);
  for (const p of players) p.ws.close(1000);
  players = [];
}
leaveTable();

// A table with a password, where people come and go.
const hostSecret = await createRoom({
  settings: {
    turnTimerSec: 0,
    disconnectGraceSec: 60,
    seatOrder: 'joined',
    watching: true,
    options: { rounds: 1 },
  },
  password: PASSWORD,
});
const ana = await open('Ana');
await sit(ana, { t: 'rejoin', ...hello('Ana'), seatSecret: hostSecret });
const uninvited = await open('Uma');
send(uninvited, { t: 'join', ...hello('Uma'), name: 'Uma' });
await refused(uninvited, 'needs_password');
send(uninvited, { t: 'watch', ...hello('Uma'), name: 'Uma', password: 'open-says-me' });
await refused(uninvited, 'wrong_password');
uninvited.ws.close(1000);

const ben = await open('Ben');
await sit(ben, { t: 'join', ...hello('Ben'), name: 'Ben', password: PASSWORD });
const cy = await open('Cy');
await sit(cy, { t: 'join', ...hello('Cy'), name: 'Cy', password: PASSWORD });
const wim = await open('Wim');
send(wim, { t: 'watch', ...hello('Wim'), name: 'Wim', password: PASSWORD });
players.push(wim);
await everyoneCatchesUp('Wim watching', () => wim.view !== null);
if (wim.view?.watcher == null || wim.view.you !== null) fail('Wim is not watching');
console.log('only those with the password came in, one of them to watch');

for (const p of [ana, ben, cy]) send(p, { t: 'ready', ready: true });
await everyoneCatchesUp('everyone ready', () =>
  players.every((p) => p.view?.seats.every((s) => s.ready)),
);
send(ana, { t: 'start' });
await everyoneCatchesUp('the start', () =>
  players.every((p) => p.view?.phase === 'playing'),
);

send(ana, { t: 'remove', id: cy.seatId });
players = players.filter((p) => p !== cy);
await refused(cy, 'removed');
const cyAgain = await open('Cy');
send(cyAgain, { t: 'rejoin', ...hello('Cy'), seatSecret: cy.secret });
await refused(cyAgain, 'bad_secret');
cyAgain.ws.close(1000);
const dana = await open('Dana');
send(dana, {
  t: 'claim',
  ...hello('Dana'),
  seatId: cy.seatId,
  name: 'Dana',
  password: PASSWORD,
});
await everyoneCatchesUp('Dana asking', () => (ana.view?.claims.length ?? 0) > 0);
const claim = ana.view?.claims[0];
if (claim?.name !== 'Dana') fail('Ana was not asked about Dana');
send(ana, { t: 'admit', claim: claim.id, allow: true });
const welcome = await next(dana);
if (welcome.t !== 'welcome' || welcome.seatId !== cy.seatId) fail('Dana has no seat');
dana.seatId = welcome.seatId;
dana.secret = welcome.seatSecret;
players.push(dana);
await everyoneCatchesUp('Dana seated', () =>
  players.every((p) => p.view?.seats.some((s) => s.name === 'Dana')),
);
console.log('Cy was removed, and Dana plays on in the seat');

send(wim, { t: 'chat', text: 'good luck' });
await everyoneCatchesUp('the chat', () =>
  players.every((p) => p.log.some((msg) => msg.t === 'chat')),
);
total += ben.log.length;
ben.ws.close(1000);
players = players.filter((p) => p !== ben);
const benAgain = await open('Ben');
await sit(benAgain, { t: 'rejoin', ...hello('Ben'), seatSecret: ben.secret });
await everyoneCatchesUp('the chat for Ben', () =>
  benAgain.log.some((msg) => msg.t === 'chat_log'),
);
const lines = benAgain.log.flatMap((msg) => (msg.t === 'chat_log' ? msg.lines : []));
if (lines.length !== 1 || lines[0]?.text !== 'good luck' || !lines[0].watching) {
  fail('Ben did not get the chat back');
}
console.log('Ben reconnected, and the chat was still there');

const short = await playToTheEnd(everyoneHearsTheMove);
if (short.game?.round !== 1) fail('the game was to have one round');
const eve = await open('Eve');
await sit(eve, { t: 'join', ...hello('Eve'), name: 'Eve', password: PASSWORD });
await everyoneCatchesUp('Eve seated', () =>
  players.every((p) => p.view?.seats.some((s) => s.name === 'Eve')),
);
send(ana, { t: 'rematch' });
await everyoneCatchesUp('the rematch', () => (eve.view?.game?.hand?.length ?? 0) > 0);
if (eve.view?.players.length !== 4 || !eve.view.game?.hand?.length) {
  fail('Eve was not dealt in');
}
await playToTheEnd(everyoneHearsTheMove);
console.log('Eve joined between games and played the next one');

leaveTable();

/** Opens a table for four, who all sit down, and starts the game. */
async function fourPlay(gameId: string, options: RoomSettings['options']): Promise<void> {
  const seatSecret = await createRoom({
    gameId,
    settings: {
      turnTimerSec: 0,
      disconnectGraceSec: 60,
      seatOrder: 'random',
      watching: true,
      options,
    },
  });
  for (const [i, name] of [...NAMES, 'Dana'].entries()) {
    await sit(
      await open(name),
      i === 0
        ? { t: 'rejoin', ...hello(name), seatSecret }
        : { t: 'join', ...hello(name), name },
    );
    await everyoneSeesTheRoom();
  }
  for (const p of players) {
    send(p, { t: 'ready', ready: true });
    await everyoneSeesTheRoom();
  }
  send(players[0] as Player, { t: 'start' });
  await everyoneSeesTheRoom();
}

for (const added of [false, true]) {
  await fourPlay('shootout', { cowtown: added, events: added ? 'both' : 'off' });
  const shootout = await playShootout();
  if (added !== (shootout.game?.events != null)) fail('the wrong game was dealt');
  const name = added ? 'Cowtown shootout with events' : 'shootout';
  console.log(`${name} over: ${shootout.game?.won?.side} won`);
  leaveTable();
}

await fourPlay('temple', {});
const temple = await playTemple();
if (Object.keys(temple.game?.over?.roles ?? {}).length !== 4) fail('nobody was unmasked');
console.log(`temple over: the ${temple.game?.over?.side}s won`);
leaveTable();

await fourPlay('mutiny', {});
console.log(`mutiny over: ${await playMutiny()} has the bridge`);
leaveTable();

await fourPlay('skyfolk', { board: 'first' });
console.log(`skyfolk: ${await playSkyfolk()} turns on the island`);
leaveTable();

console.log(`ok: ${total} messages, none carried another player's secret or hand`);
