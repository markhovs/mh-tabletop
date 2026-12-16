import type { ServerMessage } from '@mh-tabletop/platform';

/** A WebSocket stand-in for tests: records what is sent and lets a test drive the server side. */
export class FakeSocket extends EventTarget {
  static readonly instances: FakeSocket[] = [];
  static reset() {
    FakeSocket.instances.length = 0;
  }
  static get last(): FakeSocket {
    const socket = FakeSocket.instances.at(-1);
    if (socket === undefined) throw new Error('No socket was opened.');
    return socket;
  }

  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readyState = FakeSocket.CONNECTING;
  readonly sent: string[] = [];

  constructor(readonly url: string) {
    super();
    FakeSocket.instances.push(this);
  }

  /** Every JSON message sent, parsed; pings are left out. */
  get messages(): Array<{ t: string; [key: string]: unknown }> {
    return this.sent.filter((s) => s !== 'ping').map((s) => JSON.parse(s));
  }

  send(data: string) {
    if (this.readyState !== FakeSocket.OPEN) throw new Error('Socket is not open.');
    this.sent.push(data);
  }

  close(code = 1000, reason = '') {
    if (this.readyState === FakeSocket.CLOSED) return;
    this.readyState = FakeSocket.CLOSED;
    this.dispatchEvent(new CloseEvent('close', { code, reason }));
  }

  // Server side.
  open() {
    this.readyState = FakeSocket.OPEN;
    this.dispatchEvent(new Event('open'));
  }
  receive(msg: ServerMessage | string) {
    const data = typeof msg === 'string' ? msg : JSON.stringify(msg);
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
  drop(code = 1006) {
    this.close(code);
  }
}
