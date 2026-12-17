/**
 * WebInput for node tests: a fixed 400 × 300 viewport, a capture that
 * records what it took and released, two zones (left and right halves),
 * and keydown and pointer fields as a browser's events carry them.
 */

import type { GestureKind, Json, ViewportInfo, ViewportPort } from '@kiln/core';
import type { ActionMap } from '../../src/actions.ts';
import {
  type Capture,
  type ContainerBox,
  type KeyDown,
  type PointerPress,
  WebInput,
} from '../../src/input.ts';

/** A 400 × 300 container at DPR 2 with no insets. */
export const VIEWPORT: ViewportInfo = {
  width: 400,
  height: 300,
  dpr: 2,
  safe: { top: 0, right: 0, bottom: 0, left: 0 },
};

/** The container's corner on screen: 10 px in, 20 px down. */
export const BOX: ContainerBox = { left: 10, top: 20 };

/** Fury's two legs on F and J (and the arrows), pause on Escape and P, pad buttons, two half-screen zones. */
export const LEGS: ActionMap<Json> = {
  keys: { KeyF: 'L', KeyJ: 'R', ArrowLeft: 'L', ArrowRight: 'R' },
  pause: ['Escape', 'KeyP'],
  pad: { 4: 'L', 5: 'R' },
  zones: [
    { action: 'L', rect: (v) => [0, 0, v.width / 2, v.height] },
    { action: 'R', rect: (v) => [v.width / 2, 0, v.width / 2, v.height] },
  ],
};

/** A capture that grants every pointer except the ones in `refused`, recording each call. */
export class RecordingCapture implements Capture {
  readonly calls: string[] = [];
  readonly refused = new Set<number>();
  private readonly held = new Set<number>();

  take(pointerId: number): boolean {
    this.calls.push(`take ${pointerId}`);
    if (this.refused.has(pointerId)) return false;
    this.held.add(pointerId);
    return true;
  }

  release(pointerId: number): void {
    if (!this.held.delete(pointerId)) return;
    this.calls.push(`release ${pointerId}`);
  }
}

/** Input bound to LEGS, with everything it delivered in order. */
export function boundInput(map: ActionMap<Json> = LEGS) {
  const viewport: ViewportPort = {
    get: () => VIEWPORT,
    subscribe: () => () => undefined,
  };
  const capture = new RecordingCapture();
  const rebinds: number[] = [];
  const input = new WebInput(viewport, capture, (bound) =>
    rebinds.push(bound.pad.length),
  );
  input.bind(map);
  const seen: string[] = [];
  input.onGesture((kind: GestureKind) => seen.push(`gesture ${kind}`));
  input.onAction((action, ms) =>
    seen.push(`${JSON.stringify(action)} at ${ms}`),
  );
  input.onPause(() => seen.push('pause'));
  return { input, capture, seen, rebinds };
}

/** A keydown's fields, unmodified and not a repeat, at 100 ms unless `fields` say otherwise; `prevented` reads preventDefault. */
export function keyDown(code: string, fields: Partial<KeyDown> = {}) {
  const state = { prevented: false };
  const event: KeyDown = {
    code,
    repeat: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    isComposing: false,
    defaultPrevented: false,
    target: null,
    timeStamp: 100,
    preventDefault: () => {
      state.prevented = true;
    },
    ...fields,
  };
  return { event, state };
}

/** A pointerdown's fields: a finger (pointer `pointerId`) at client (x, y) at `timeStamp`. */
export function press(
  pointerId: number,
  x: number,
  y: number,
  timeStamp: number,
  fields: Partial<PointerPress> = {},
): PointerPress {
  return {
    pointerId,
    pointerType: 'touch',
    button: 0,
    buttons: 1,
    clientX: x,
    clientY: y,
    target: null,
    timeStamp,
    ...fields,
  };
}

/** An element whose closest() answers for `tag` (a 'button', a 'textarea') as the DOM would. */
export function elementLike(tag: string): EventTarget {
  const target = new EventTarget();
  return Object.assign(target, {
    closest: (selector: string) =>
      selector.split(',').some((part) => part.trim().split(/[[:]/)[0] === tag)
        ? target
        : null,
  });
}
