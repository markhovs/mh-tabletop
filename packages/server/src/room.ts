import { DurableObject } from 'cloudflare:workers';

/** One game room: its state, its players' sockets, and its timers. */
export class Room extends DurableObject<Env> {}
