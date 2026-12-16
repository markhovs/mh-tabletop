import { type RoomView, zChat } from '@mh-tabletop/platform';
import { Button, type Layout, Sheet } from '@mh-tabletop/ui';
import { useEffect, useRef, useState } from 'react';

import type { ChatEntry } from '../room/client';

/** Table talk: a button with an unread count, and a sheet to read and write in. */
export function Chat({
  chat,
  seats,
  you,
  layout,
  send,
}: {
  chat: readonly ChatEntry[];
  seats: RoomView<unknown>['seats'];
  you: string | null;
  layout: Layout;
  send(msg: { t: 'chat'; text: string }): boolean;
}) {
  const [open, setOpen] = useState(false);
  const [seenAt, setSeenAt] = useState(0);
  const [text, setText] = useState('');
  const latest = chat.at(-1)?.at ?? 0;
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!open) return;
    setSeenAt(latest);
    // Newest at the bottom, in view: on opening and as messages arrive.
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [open, latest]);

  const unread = open ? 0 : chat.filter((m) => m.at > seenAt && m.from !== you).length;
  const nameOf = (id: string) => seats.find((s) => s.id === id)?.name ?? 'Someone';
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
                <li key={`${m.at}:${m.from}`} className="flex flex-col">
                  <span className="text-xs font-semibold text-ink-muted">
                    {nameOf(m.from)}
                  </span>
                  <span className="break-words">{m.text}</span>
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
