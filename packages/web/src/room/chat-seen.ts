/** Up to when this page has read one table's chat, by the time of the last line read. */
export interface ChatSeen {
  /** `null` when this page hasn't followed the chat before. */
  get(): number | null;
  set(at: number): void;
}

/** Kept in `storage` (normally `sessionStorage`), so it survives a reload. */
export function chatSeen(storage: Storage, code: string): ChatSeen {
  const key = `owlgames:chat-seen:${code}`;
  return {
    get() {
      const at = Number(storage.getItem(key) ?? Number.NaN);
      return Number.isFinite(at) ? at : null;
    },
    set: (at) => storage.setItem(key, String(at)),
  };
}
