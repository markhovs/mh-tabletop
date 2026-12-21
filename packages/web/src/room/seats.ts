import { type Owl, zOwl } from '@mh-tabletop/platform';
import * as z from 'zod/mini';

const SEATS_KEY = 'owlgames:seats';
const NAME_KEY = 'owlgames:name';
const OWL_KEY = 'owlgames:owl';

const zSeat = z.strictObject({
  code: z.string(),
  gameId: z.string(),
  seatId: z.string(),
  seatSecret: z.string(),
  name: z.string(),
  savedAt: z.number(),
});
const zSeats = z.record(z.string(), zSeat);

/** A seat this browser holds, so it can come back to the table. */
export type StoredSeat = z.infer<typeof zSeat>;

export interface SeatStore {
  get(code: string): StoredSeat | null;
  put(seat: StoredSeat): void;
  forget(code: string): void;
  /** Newest first. */
  all(): StoredSeat[];
  lastName(): string | null;
  setLastName(name: string): void;
  /** The owl last chosen on this device, if it is one there is. */
  lastOwl(): Owl | null;
  setLastOwl(owl: Owl): void;
}

/** Seats kept in `storage` (normally `localStorage`) as one JSON map by room code. */
export function localSeatStore(storage: Storage): SeatStore {
  const read = (): Record<string, StoredSeat> => {
    try {
      const parsed = zSeats.safeParse(JSON.parse(storage.getItem(SEATS_KEY) ?? '{}'));
      return parsed.success ? parsed.data : {};
    } catch {
      return {};
    }
  };
  const write = (seats: Record<string, StoredSeat>) =>
    storage.setItem(SEATS_KEY, JSON.stringify(seats));

  return {
    get: (code) => read()[code] ?? null,
    put(seat) {
      write({ ...read(), [seat.code]: seat });
    },
    forget(code) {
      const { [code]: _gone, ...rest } = read();
      write(rest);
    },
    all: () => Object.values(read()).sort((a, b) => b.savedAt - a.savedAt),
    lastName: () => storage.getItem(NAME_KEY),
    setLastName: (name) => storage.setItem(NAME_KEY, name),
    lastOwl() {
      try {
        const parsed = zOwl.safeParse(JSON.parse(storage.getItem(OWL_KEY) ?? 'null'));
        return parsed.success ? parsed.data : null;
      } catch {
        return null;
      }
    },
    setLastOwl: (owl) => storage.setItem(OWL_KEY, JSON.stringify(owl)),
  };
}
