import type {
  Layout,
  SeatAnchors,
  SeatPlace,
  StageInsets,
  StageSize,
} from '@mh-tabletop/ui';
import { type RefObject, useLayoutEffect, useState } from 'react';

export interface StageMetrics {
  stage: StageSize;
  insets: StageInsets;
  seats: SeatAnchors;
  layout: Layout;
}

const EMPTY: StageMetrics = {
  stage: { width: 0, height: 0, unit: 16, piece: 1 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
  seats: {},
  layout: 'compact',
};

const layoutFor = (width: number): Layout =>
  width < 640 ? 'compact' : width < 1024 ? 'regular' : 'wide';

/**
 * Measures the stage and what the frame puts over it. Elements marked
 * `data-frame-edge="top|right|bottom|left"` reach into the stage from that
 * edge; elements marked `data-seat-anchor="<seat id>"` are seats, anchored at
 * their centre, and cover the area of the nearest `data-seat` around them.
 */
export function measureStage(frame: Element, stage: Element): StageMetrics {
  const box = stage.getBoundingClientRect();
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const el of frame.querySelectorAll<HTMLElement>('[data-frame-edge]')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    switch (el.dataset.frameEdge) {
      case 'top':
        insets.top = Math.max(insets.top, r.bottom - box.top);
        break;
      case 'bottom':
        insets.bottom = Math.max(insets.bottom, box.bottom - r.top);
        break;
      case 'left':
        insets.left = Math.max(insets.left, r.right - box.left);
        break;
      case 'right':
        insets.right = Math.max(insets.right, box.right - r.left);
        break;
    }
  }
  const seats: Record<string, SeatPlace> = {};
  for (const el of frame.querySelectorAll<HTMLElement>('[data-seat-anchor]')) {
    const r = el.getBoundingClientRect();
    const id = el.dataset.seatAnchor;
    if (id === undefined) continue;
    const all = (el.closest('[data-seat]') ?? el).getBoundingClientRect();
    seats[id] = {
      x: Math.round(r.left + r.width / 2 - box.left),
      y: Math.round(r.top + r.height / 2 - box.top),
      area: {
        x: Math.round(all.left - box.left),
        y: Math.round(all.top - box.top),
        width: Math.round(all.width),
        height: Math.round(all.height),
      },
    };
  }
  const style = getComputedStyle(stage);
  const read = (name: string, otherwise: number) => {
    const value = Number.parseFloat(style.getPropertyValue(name));
    return Number.isFinite(value) ? value : otherwise;
  };
  return {
    stage: {
      width: Math.round(box.width),
      height: Math.round(box.height),
      unit: read('--og-u', 16),
      piece: read('--og-piece', 1),
    },
    insets: {
      top: Math.round(insets.top),
      right: Math.round(insets.right),
      bottom: Math.round(insets.bottom),
      left: Math.round(insets.left),
    },
    seats,
    layout: layoutFor(box.width),
  };
}

const same = (a: StageMetrics, b: StageMetrics) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Keeps the stage's metrics current as the frame, its controls, or its seats change size or place. */
export function useStageMetrics(
  frame: RefObject<HTMLElement | null>,
  stage: RefObject<HTMLElement | null>,
): StageMetrics {
  const [metrics, setMetrics] = useState(EMPTY);
  // After every render: seats and controls may have moved without resizing.
  useLayoutEffect(() => {
    const [f, s] = [frame.current, stage.current];
    if (f === null || s === null) return;
    const next = measureStage(f, s);
    setMetrics((prev) => (same(prev, next) ? prev : next));
  });
  useLayoutEffect(() => {
    const [f, s] = [frame.current, stage.current];
    if (f === null || s === null) return;
    const measure = () => {
      const next = measureStage(f, s);
      setMetrics((prev) => (same(prev, next) ? prev : next));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(s);
    for (const el of f.querySelectorAll('[data-frame-edge], [data-seat-anchor]')) {
      observer.observe(el);
    }
    // Seats move without resizing when a rail of them scrolls, or a font arrives.
    f.addEventListener('scroll', measure, { capture: true, passive: true });
    document.fonts.addEventListener('loadingdone', measure);
    return () => {
      observer.disconnect();
      f.removeEventListener('scroll', measure, { capture: true });
      document.fonts.removeEventListener('loadingdone', measure);
    };
  }, [frame, stage]);
  return metrics;
}
