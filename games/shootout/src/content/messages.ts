import type { Refusal } from '../types';
import { cards } from './cards';
import { events } from './events';

/** What a player is told about a move the rules don't allow. */
export const refusals: Record<Refusal, string> = {
  over: 'The game is over.',
  not_now: 'That can’t be done right now.',
  not_in_hand: 'That card isn’t in your hand.',
  no_target: 'Choose another player first.',
  needless_target: 'That card isn’t played on anyone.',
  out_of_reach: 'They are too far away.',
  shot_already: 'You have already fired this turn.',
  nothing_to_take: 'There is no such card to take.',
  have_one: 'You already have one of those on the table.',
  jailed_already: 'They are locked up already.',
  not_the_sheriff: 'Nobody locks up the sheriff.',
  wrong_card: 'That card doesn’t help here.',
  healthy: 'You have all your lives.',
  too_many: 'That is more than you need to discard.',
  no_pay: 'Choose another card from your hand to discard with it.',
  needless_pay: 'That card is played on its own.',
  not_on_table: 'That card doesn’t lie in front of you.',
  settling: 'It can be used from your next turn.',
  unaffected: 'Diamond cards can’t touch them.',
  quiet: 'Nothing in front of you works on this turn.',
  last_life: 'Not with your last life.',
  used_up: 'That has been used as often as it may be this turn.',
  no_beer: `${events.preacher.name}: no ${cards.beer.name}.`,
  no_shots: `${events.sermon.name}: no ${cards.shot.name}s on your own turn.`,
  no_laying: `${events.judge.name}: nothing may be laid down.`,
  other_suit: `${events.handcuffs.name}: that isn’t the suit you named.`,
  must_first: `${events['frontier-law'].name}: play the card you showed first.`,
};
