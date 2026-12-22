import { type ChatLine, zChat } from '@mh-tabletop/platform';
import { Button, type Layout, Sheet } from '@mh-tabletop/ui';
import { useEffect, useRef, useState } from 'react';

import type { RoomRefusal } from '../room/client';

/** Table talk: a button with an unread count, and a sheet to read and write in. */
export function Chat({
  chat,
  me,
  seenAt,
  onRead,
  refusal,
  layout,
  send,
}: {
  chat: readonly ChatLine[];
  /** The seat or watcher this is, whose own messages need no notice. */
  me: string | null;
  /** Up to when the chat has been read. */
  seenAt: number;
  /** The chat is open, with its newest line in view. */
  onRead(): void;
  /** What the table last turned down: a message of ours goes back in the box. */
  refusal: RoomRefusal | null;
  layout: Layout;
  send(msg: { t: 'chat'; text: string }): boolean;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const lastSent = useRef('');
  const latest = chat.at(-1)?.id;
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!open || latest === undefined) return;
    onRead();
    // Newest at the bottom, in view: on opening and as messages arrive.
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [open, latest, onRead]);

  useEffect(() => {
    if (refusal?.of !== 'chat') return;
    const unsent = lastSent.current;
    lastSent.current = '';
    // Before what was typed since, so that nothing is lost.
    setText((typed) => [unsent, typed].filter((part) => part !== '').join(' '));
  }, [refusal]);

  const unread = open ? 0 : chat.filter((m) => m.at > seenAt && m.from !== me).length;
  const parsed = zChat.safeParse(text);

  return (
    <>
      <Button variant="quiet" onClick={() => setOpen(true)}>
        {unread > 0 ? (
          <>
            <span aria-hidden="true">Chat</span>
            <span className="sr-only">Chat, {unread} unread</span>
            <span
              aria-hidden="true"
              className="grid min-w-5 place-items-center rounded-full bg-accent px-1.5 text-xs font-bold text-[#2a1a05]"
            >
              {unread}
            </span>
          </>
        ) : (
          'Chat'
        )}
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Chat"
        side={layout === 'compact' ? 'bottom' : 'right'}
        scroll={false}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {chat.length === 0 ? (
            <p className="text-ink-muted">No messages yet.</p>
          ) : (
            <ol ref={list} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
              {chat.map((m) => (
                <li key={m.id} className="flex flex-col">
                  <span className="flex items-baseline gap-1.5 text-xs">
                    <span
                      className={`font-semibold ${m.watching ? 'text-watcher' : 'text-ink-muted'}`}
                    >
                      {m.name}
                    </span>
                    {m.watching ? <span className="text-ink-muted">watching</span> : null}
                  </span>
                  <span className="select-text break-words">{m.text}</span>
                </li>
              ))}
            </ol>
          )}
          <form
            className="flex shrink-0 gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (
                parsed.success &&
                parsed.data !== '' &&
                send({ t: 'chat', text: parsed.data })
              ) {
                lastSent.current = parsed.data;
                setText('');
              }
            }}
          >
            <input
              aria-label="Message"
              value={text}
              onChange={(event) => setText(event.target.value)}
              autoComplete="off"
              enterKeyHint="send"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-ink/20 bg-black/25 px-3 text-ink focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
            />
            <Button type="submit">Send</Button>
          </form>
        </div>
      </Sheet>
    </>
  );
}
