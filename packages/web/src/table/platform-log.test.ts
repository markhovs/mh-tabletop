import { DEFAULT_SETTINGS, owlFor } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { lobbyView, playingView } from '../test/fixtures';
import { describeEntry, platformLog } from './platform-log';

const ana = {
  id: 'seat_ana',
  name: 'Ana',
  owl: owlFor('seat_ana'),
  connected: true,
  ready: false,
  open: false,
};
const ben = {
  id: 'seat_ben',
  name: 'Ben',
  owl: owlFor('seat_ben'),
  connected: true,
  ready: false,
  open: false,
};
const cy = {
  id: 'seat_cy',
  name: 'Cy',
  owl: owlFor('seat_cy'),
  connected: true,
  ready: true,
  open: false,
};

const say = (
  prev: Parameters<typeof platformLog>[0],
  next: Parameters<typeof platformLog>[1],
) =>
  // Described against the newer view's seats, as the table does.
  platformLog(prev, next).map((entry) => describeEntry(entry, next.seats));

describe('the platform log', () => {
  it('says nothing about the first view', () => {
    expect(platformLog(null, lobbyView())).toEqual([]);
  });

  it('notices who joins and leaves', () => {
    expect(say(lobbyView({ seats: [ana] }), lobbyView({ seats: [ana, ben] }))).toEqual([
      'Ben joined',
    ]);
    expect(say(lobbyView({ seats: [ana, ben] }), lobbyView({ seats: [ana] }))).toEqual([
      'Ben left',
    ]);
  });

  it('notices a player being removed and someone taking the seat', () => {
    const before = playingView({ seats: [ana, ben] });
    const empty = { ...before, seats: [ana, { ...ben, open: true, connected: false }] };
    const dana = { ...ben, name: 'Dana' };
    expect(say(before, empty)).toEqual(['Ben was removed']);
    expect(say(empty, { ...before, seats: [ana, dana] })).toEqual([
      'Dana took Ben’s seat',
    ]);
    // Left out of the next game, which is no news any more.
    const next = playingView({ seats: [ana], gameNumber: 2 });
    expect(say({ ...empty, phase: 'finished' }, next)).toEqual(['Rematch started']);
  });

  it('notices settings that change between games, but not the fiddling before the first', () => {
    const settings = { ...DEFAULT_SETTINGS, turnTimerSec: 60 as const };
    const done = playingView({ phase: 'finished', seats: [ana, ben] });
    expect(say(done, { ...done, settings })).toEqual(['Ana changed the settings']);
    expect(say(done, { ...done, password: true })).toEqual(['Ana changed the settings']);
    const lobby = lobbyView({ seats: [ana, ben] });
    expect(say(lobby, { ...lobby, settings })).toEqual([]);
  });

  it('notices a watcher who joins the next game', () => {
    const wim = { id: 'watcher_wim', name: 'Wim', next: false };
    const xan = { id: 'watcher_x', name: 'Xan', next: true };
    const before = playingView({ watchers: [wim, xan] });
    const after = { ...before, watchers: [{ ...wim, next: true }, xan] };
    expect(say(before, after)).toEqual(['Wim joins the next game']);
    expect(say(after, before)).toEqual([]);
  });

  it('says why a game ended with nobody winning', () => {
    const playing = playingView({ seats: [ana, ben] });
    const ended = {
      ...playing,
      phase: 'finished' as const,
      game: null,
    };
    const because = (endedBy: 'update' | 'absence') =>
      say(playing, { ...ended, endedBy });
    expect(because('update')).toEqual(['The game ended with an update']);
    expect(because('absence')).toEqual(['The game ended because everyone had left']);
  });

  it('notices a new host', () => {
    const before = lobbyView({ seats: [ana, ben] });
    expect(say(before, { ...before, hostSeatId: 'seat_ben' })).toEqual([
      'Ben is the host now',
    ]);
  });

  it('notices who gets ready', () => {
    expect(
      say(
        lobbyView({ seats: [ana, ben] }),
        lobbyView({ seats: [ana, { ...ben, ready: true }] }),
      ),
    ).toEqual(['Ben is ready']);
  });

  it('notices the start, the winners and a rematch', () => {
    const lobby = lobbyView({ seats: [ana, cy] });
    const playing = { ...lobby, phase: 'playing' as const, gameNumber: 1 };
    const finished = {
      ...lobby,
      phase: 'finished' as const,
      gameNumber: 1,
      result: { winners: ['seat_ana', 'seat_cy'] },
    };
    expect(say(lobby, playing)).toEqual(['Game started']);
    expect(say(playing, finished)).toEqual(['Ana and Cy won']);
    expect(say(finished, { ...playing, gameNumber: 2 })).toEqual(['Rematch started']);
  });

  it('names a crowd of winners the way people say it', () => {
    const three = lobbyView({ seats: [ana, ben, cy] });
    const finished = {
      ...three,
      phase: 'finished' as const,
      result: { winners: ['seat_ana', 'seat_ben', 'seat_cy'] },
    };
    expect(say({ ...three, phase: 'playing' }, finished)).toEqual([
      'Ana, Ben and Cy won',
    ]);
  });

  it('notices a rematch by its number when the end of the last game was missed', () => {
    expect(say(playingView(), playingView({ gameNumber: 2 }))).toEqual([
      'Rematch started',
    ]);
  });

  it('names the winner of a rematch that was missed from start to finish', () => {
    const over = { phase: 'finished', turn: null } as const;
    expect(
      say(
        playingView({ ...over, result: { winners: ['seat_ana'] } }),
        playingView({ ...over, gameNumber: 2, result: { winners: ['seat_ben'] } }),
      ),
    ).toEqual(['Rematch started', 'Ben won']);
  });

  it('notices a seat that moved to another device, also before this page was here', () => {
    const moves = [{ id: 'move_1', name: 'Ana', by: 'Ben' }];
    const line = 'Ana is now on another device, allowed by Ben';
    expect(say(playingView(), playingView({ moves }))).toEqual([line]);
    expect(say(null, playingView({ moves }))).toEqual([line]);
    expect(say(playingView({ moves }), playingView({ moves }))).toEqual([]);
  });
});
