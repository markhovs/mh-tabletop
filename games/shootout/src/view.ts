import type { PlayerId } from '@mh-tabletop/platform';

import { beerLives, handLimit } from './abilities';
import { distance, reach } from './distance';
import { legalIntents, stuckCards } from './legal';
import { nextPlayer } from './rounds';
import { person, threeWay } from './state';
import type { CardId, PersonView, ShootoutState, ShootoutView, Step } from './types';

/** What only this player may know: their hand, and cards they look at alone. */
export function secretsOf(s: ShootoutState, player: PlayerId): CardId[] {
  return [...person(s, player).hand, ...privateCards(s, player)];
}

function privateCards(s: ShootoutState, player: PlayerId | null): CardId[] {
  const step = s.steps.at(-1);
  const looking = step?.t === 'put-back' || step?.t === 'give';
  return looking && step.player === player ? [...step.cards] : [];
}

/** What everyone sees the table wait for. */
function asking(s: ShootoutState, step: Step): ShootoutView['asking'] {
  const { t, player } = step;
  const asked = {
    t,
    player,
    by: null,
    needs: 1,
    open: [],
    why: null,
    at: null,
    flinch: false,
  };
  switch (step.t) {
    case 'dodge':
      return {
        ...asked,
        by: step.by,
        needs: step.needs,
        at: step.at ?? null,
        flinch: step.flinch === true,
      };
    case 'ambush':
      return { ...asked, by: step.by };
    case 'duel':
      return { ...asked, by: step.against };
    case 'brawl':
      return { ...asked, by: step.target };
    case 'inherit':
      return { ...asked, by: step.from };
    case 'give':
      return { ...asked, by: step.to[0] ?? null };
    case 'discard':
      return { ...asked, needs: person(s, player).hand.length - handLimit(s, player) };
    case 'last-chance': {
      // In beers: some characters gain more than one life from each.
      const short = 1 - person(s, player).lives;
      return { ...asked, by: step.by, needs: Math.ceil(short / beerLives(s, player)) };
    }
    case 'pick':
      return { ...asked, open: [...step.cards] };
    case 'choose':
      return { ...asked, open: [...step.cards], why: step.why };
    case 'put-back':
      return { ...asked, needs: step.cards.length - step.keep };
    case 'guess':
      return { ...asked, needs: step.right };
    default:
      return asked;
  }
}

/** The events, of which only the next one lies face up. */
function eventsOf(s: ShootoutState): ShootoutView['events'] {
  if (s.events === null) return null;
  const { now, coming } = s.events;
  const { suit = null, must = null } = s.turn;
  const next = coming[0] ?? null;
  return { now, next, left: coming.length, after: nextPlayer(s, s.events), suit, must };
}

export function viewFor(s: ShootoutState, viewer: PlayerId | null): ShootoutView {
  const me = viewer === null ? undefined : s.people[viewer];
  const people: Record<PlayerId, PersonView> = {};
  for (const id of s.players) {
    const p = person(s, id);
    const known =
      id === viewer ||
      p.role === 'sheriff' ||
      s.fell.includes(id) ||
      s.won !== null ||
      threeWay(s);
    const measured = me !== undefined && !me.out && !p.out && id !== viewer;
    people[id] = {
      character: p.character,
      // A dynamite can take more lives than there were.
      lives: Math.max(0, p.lives),
      maxLives: p.maxLives,
      cards: p.hand.length,
      table: [...p.table],
      role: known ? p.role : null,
      out: p.out,
      borrowed: p.borrowed ?? null,
      spare: p.spare ?? null,
      ghost: p.ghost === true,
      distance: measured && viewer !== null ? distance(s, viewer, id) : null,
    };
  }
  const step = s.steps.at(-1);
  return {
    you: me === undefined ? null : viewer,
    hand: [...(me?.hand ?? [])],
    role: me?.role ?? null,
    reach: viewer === null || me === undefined || me.out ? null : reach(s, viewer),
    people,
    turn: { player: s.turn.player, number: s.turn.number },
    events: eventsOf(s),
    deckCount: s.deck.length,
    discard: s.discard.at(-1) ?? null,
    settling: [...s.turn.laid],
    asking: step === undefined ? null : asking(s, step),
    private: privateCards(s, viewer),
    moves: viewer === null ? [] : legalIntents(s, viewer),
    stuck: viewer === null ? {} : stuckCards(s, viewer),
    log: [...s.log],
    won: s.won,
  };
}
