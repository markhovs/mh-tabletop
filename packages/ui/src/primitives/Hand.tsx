import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react';

import { Card } from './Card';

export interface HandCard {
  id: string;
  /** What a screen reader says for this card. */
  label: string;
  face: ReactNode;
  disabled?: boolean;
}

export interface HandProps {
  label: string;
  cards: readonly HandCard[];
  onPlay(id: string): void;
  /** Nothing can be played, e.g. while a move is waiting for the server. */
  disabled?: boolean;
}

/** How far a card must be dragged up to be played, in px. */
const PLAY_DISTANCE = 60;
/** Degrees between neighbouring cards in the fan. */
const FAN = 6;

/**
 * The player's cards, fanned. Tap a card to lift it and tap again (or drag it
 * up) to play it. With a keyboard, the arrow keys move between cards and
 * Enter or Space plays the one in focus.
 */
export function Hand({ label, cards, onPlay, disabled = false }: HandProps) {
  const [focus, setFocus] = useState(0);
  const [lifted, setLifted] = useState<string | null>(null);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);

  const playable = (card: HandCard | undefined) =>
    card !== undefined && !card.disabled && !disabled;

  const play = (card: HandCard | undefined) => {
    if (!playable(card) || card === undefined) return;
    setLifted(null);
    onPlay(card.id);
  };

  const move = (from: number, step: 1 | -1) => {
    for (let i = 1; i <= cards.length; i++) {
      const next = (from + step * i + cards.length) % cards.length;
      if (playable(cards[next])) {
        setFocus(next);
        buttons.current[next]?.focus();
        return;
      }
    }
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      move(index, 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(index, -1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      play(cards[index]);
    }
  };

  const middle = (cards.length - 1) / 2;
  return (
    <fieldset
      aria-label={label}
      disabled={disabled}
      className="m-0 flex min-w-0 items-end justify-center border-0 px-4 pt-0 pb-2"
    >
      {cards.map((card, index) => (
        <Card
          key={card.id}
          ref={(element) => {
            buttons.current[index] = element;
          }}
          label={card.label}
          face={card.face}
          disabled={!playable(card)}
          selected={lifted === card.id}
          tabIndex={index === focus ? 0 : -1}
          style={{ rotate: (index - middle) * FAN, transformOrigin: '50% 120%' }}
          className="-mx-2"
          onFocus={() => setFocus(index)}
          onKeyDown={(event) => onKeyDown(event, index)}
          onClick={() => (lifted === card.id ? play(card) : setLifted(card.id))}
          drag={playable(card) ? 'y' : false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={0.6}
          dragSnapToOrigin
          onDragEnd={(_event, info) => {
            if (info.offset.y < -PLAY_DISTANCE) play(card);
          }}
        />
      ))}
    </fieldset>
  );
}
