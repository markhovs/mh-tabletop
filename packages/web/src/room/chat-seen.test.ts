import { beforeEach, expect, it } from 'vitest';

import { chatSeen } from './chat-seen';

beforeEach(() => sessionStorage.clear());

it('remembers each table’s own', () => {
  const here = chatSeen(sessionStorage, 'ABCD2345');
  expect(here.get()).toBeNull();
  here.set(12);
  expect(chatSeen(sessionStorage, 'ABCD2345').get()).toBe(12);
  expect(chatSeen(sessionStorage, 'WXYZ2345').get()).toBeNull();
});

it('starts over when what it finds makes no sense', () => {
  sessionStorage.setItem('owlgames:chat-seen:ABCD2345', 'yesterday');
  expect(chatSeen(sessionStorage, 'ABCD2345').get()).toBeNull();
});
