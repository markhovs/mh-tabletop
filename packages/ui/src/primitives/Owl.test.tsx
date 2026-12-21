import { OWL_PARTS, type Owl as OwlParts } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { renderUi } from '../test/render';
import { OWL_COLOURS, Owl } from './Owl';

const owl = (parts: Partial<OwlParts> = {}): OwlParts => ({
  colour: 0,
  tufts: 0,
  eyes: 0,
  extra: 0,
  ...parts,
});

async function drawn(parts: OwlParts) {
  const screen = await renderUi(<Owl owl={parts} />);
  const svg = screen.container.querySelector('svg');
  if (svg === null) throw new Error('no owl drawn');
  return svg;
}

describe('an owl', () => {
  it('has a colour for every colour there is, each its own', () => {
    expect(OWL_COLOURS).toHaveLength(OWL_PARTS.colour);
    expect(new Set(OWL_COLOURS.map(([body]) => body)).size).toBe(OWL_PARTS.colour);
  });

  it('is drawn for every part there is, and each part changes it', async () => {
    const plain = (await drawn(owl())).innerHTML;
    for (const [part, count] of Object.entries(OWL_PARTS)) {
      for (let i = 1; i < count; i++) {
        const svg = await drawn(owl({ [part]: i }));
        expect(svg.querySelectorAll('path').length).toBeGreaterThan(5);
        expect(svg.innerHTML, `${part} ${i}`).not.toBe(plain);
      }
    }
  });

  it('is the same owl for the same parts', async () => {
    const parts = owl({ colour: 4, tufts: 2, eyes: 3, extra: 5 });
    expect((await drawn(parts)).innerHTML).toBe((await drawn(parts)).innerHTML);
  });

  it('is only a picture: whatever shows it says whose it is', async () => {
    expect((await drawn(owl())).getAttribute('aria-hidden')).toBe('true');
  });
});
