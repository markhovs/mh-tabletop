import type { ChatLine } from '@mh-tabletop/platform';
import { useEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { RoomRefusal } from '../room/client';
import { renderWithRouter } from '../test/router';
import { Chat } from './Chat';

const fromBen = (text: string, at: number): ChatLine => ({
  id: `chat_${at}`,
  from: 'seat_ben',
  name: 'Ben',
  watching: false,
  text,
  at,
});

/** The chat as the table keeps it: what was read stays read. */
function Reading({ chat }: { chat: readonly ChatLine[] }) {
  const [seenAt, setSeenAt] = useState(0);
  return (
    <Chat
      chat={chat}
      me="seat_ana"
      layout="compact"
      seenAt={seenAt}
      onRead={() => setSeenAt(chat.at(-1)?.at ?? 0)}
      refusal={null}
      send={vi.fn()}
    />
  );
}

/** A chat whose table can turn messages down, through what it hands to `expose`. */
function Refused({ expose }: { expose(set: (refused: RoomRefusal) => void): void }) {
  const [refused, setRefused] = useState<RoomRefusal | null>(null);
  useEffect(() => expose(setRefused), [expose]);
  return (
    <Chat
      chat={[]}
      me="seat_ana"
      layout="compact"
      seenAt={0}
      onRead={() => {}}
      refusal={refused}
      send={() => true}
    />
  );
}

describe('Chat', () => {
  it('sends what you type, tidied, and clears the box', async () => {
    const send = vi.fn(() => true);
    const { screen } = await renderWithRouter(
      <Chat
        chat={[]}
        me="seat_ana"
        layout="compact"
        seenAt={0}
        onRead={() => {}}
        refusal={null}
        send={send}
      />,
    );
    await screen.getByRole('button', { name: 'Chat' }).click();
    const box = screen.getByRole('textbox', { name: 'Message' });
    await userEvent.fill(box, '  good game  ');
    await userEvent.keyboard('{Enter}');
    expect(send).toHaveBeenCalledWith({ t: 'chat', text: 'good game' });
    await expect.element(box).toHaveValue('');
  });

  describe('when the table turns a message down', () => {
    const refusal = (of: 'chat' | 'intent') => ({
      code: 'rate_limited' as const,
      message: 'Slow down a little.',
      of,
    });
    const open = async () => {
      let set: (refused: RoomRefusal) => void = () => {};
      const { screen } = await renderWithRouter(
        <Refused
          expose={(setRefused) => {
            set = setRefused;
          }}
        />,
      );
      await screen.getByRole('button', { name: 'Chat' }).click();
      const box = screen.getByRole('textbox', { name: 'Message' });
      const say = async (text: string) => {
        await userEvent.fill(box, text);
        await userEvent.keyboard('{Enter}');
        await expect.element(box).toHaveValue('');
      };
      return { box, say, refuse: (of: 'chat' | 'intent') => set(refusal(of)) };
    };

    it('puts it back in the box, each time', async () => {
      const { box, say, refuse } = await open();
      await say('good game');
      refuse('chat');
      await expect.element(box).toHaveValue('good game');
      await userEvent.keyboard('{Enter}');
      await expect.element(box).toHaveValue('');
      refuse('chat');
      await expect.element(box).toHaveValue('good game');
    });

    it('keeps what was typed since, after it', async () => {
      const { box, say, refuse } = await open();
      await say('good game');
      await userEvent.fill(box, 'again?');
      refuse('chat');
      await expect.element(box).toHaveValue('good game again?');
    });

    it('leaves the box alone when a move was turned down', async () => {
      const { box, say, refuse } = await open();
      await say('good game');
      refuse('intent');
      await expect.element(box).toHaveValue('');
    });
  });

  it('shows who said what', async () => {
    const { screen } = await renderWithRouter(
      <Chat
        chat={[fromBen('hi all', 1)]}
        me="seat_ana"
        layout="compact"
        seenAt={0}
        onRead={() => {}}
        refusal={null}
        send={vi.fn()}
      />,
    );
    await screen.getByRole('button', { name: /^Chat/ }).click();
    await expect.element(screen.getByText('Ben', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('hi all', { exact: true })).toBeVisible();
  });

  it('counts unread messages from others while it is closed', async () => {
    const chat = [
      fromBen('one', 1),
      fromBen('two', 2),
      { ...fromBen('mine', 3), from: 'seat_ana', name: 'Ana' },
    ];
    const { screen } = await renderWithRouter(<Reading chat={chat} />);
    await screen.getByRole('button', { name: 'Chat, 2 unread' }).click();
    await screen.getByRole('button', { name: 'Close' }).click();
    await expect
      .element(screen.getByRole('button', { name: 'Chat', exact: true }))
      .toBeVisible();
  });

  it('tells watchers from players, by more than a colour', async () => {
    const chat = [
      fromBen('hi', 1),
      { ...fromBen('nice', 2), from: 'watcher_wim', name: 'Wim', watching: true },
    ];
    const { screen } = await renderWithRouter(<Reading chat={chat} />);
    await screen.getByRole('button', { name: /^Chat/ }).click();
    const lines = screen.getByRole('dialog').getByRole('listitem');
    await expect.element(lines.nth(0)).not.toMatchTextContent('watching');
    await expect.element(lines.nth(1)).toMatchTextContent(/Wim.*watching.*nice/);
    const colour = (name: string) =>
      getComputedStyle(screen.getByText(name, { exact: true }).element()).color;
    expect(colour('Wim')).not.toBe(colour('Ben'));
  });

  it('counts only what came since the last look', async () => {
    const chat = [fromBen('one', 1), fromBen('two', 2), fromBen('three', 3)];
    const onRead = vi.fn();
    const { screen } = await renderWithRouter(
      <Chat
        chat={chat}
        me="seat_ana"
        layout="compact"
        seenAt={2}
        onRead={onRead}
        refusal={null}
        send={vi.fn()}
      />,
    );
    await screen.getByRole('button', { name: 'Chat, 1 unread' }).click();
    await expect.element(screen.getByText('three')).toBeVisible();
    expect(onRead).toHaveBeenCalledOnce();
  });

  it('keeps the newest message and the input on screen with a long history', async () => {
    const chat = Array.from({ length: 60 }, (_, i) => fromBen(`message ${i}`, i + 1));
    const { screen } = await renderWithRouter(
      <Chat
        chat={chat}
        me="seat_ana"
        layout="compact"
        seenAt={0}
        onRead={() => {}}
        refusal={null}
        send={vi.fn()}
      />,
    );
    await screen.getByRole('button', { name: /^Chat/ }).click();
    await expect
      .element(screen.getByRole('textbox', { name: 'Message' }))
      .toBeInViewport();
    await expect
      .element(screen.getByText('message 59', { exact: true }))
      .toBeInViewport();
    await expect.element(screen.getByRole('button', { name: 'Close' })).toBeInViewport();
  });

  it('is a bottom sheet on phones and a side panel on wide screens', async () => {
    const phone = await renderWithRouter(
      <Chat
        chat={[]}
        me="seat_ana"
        layout="compact"
        seenAt={0}
        onRead={() => {}}
        refusal={null}
        send={vi.fn()}
      />,
    );
    await phone.screen.getByRole('button', { name: 'Chat' }).click();
    await expect
      .element(phone.screen.getByRole('dialog', { name: 'Chat' }))
      .toHaveAttribute('data-side', 'bottom');
  });

  it('opens at the side on wide screens', async () => {
    const wide = await renderWithRouter(
      <Chat
        chat={[]}
        me="seat_ana"
        layout="wide"
        seenAt={0}
        onRead={() => {}}
        refusal={null}
        send={vi.fn()}
      />,
    );
    await wide.screen.getByRole('button', { name: 'Chat' }).click();
    await expect
      .element(wide.screen.getByRole('dialog', { name: 'Chat' }))
      .toHaveAttribute('data-side', 'right');
  });
});
