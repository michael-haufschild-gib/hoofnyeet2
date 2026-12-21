/**
 * The page's DOM events wired to WebInput: gestures on the window, keys on
 * the window, pointers and the edge guard on the game's container.
 */

import type {
  FramePort,
  Json,
  LifecyclePort,
  Scope,
  ViewportPort,
} from '@kiln/core';
import { type Capture, WebInput } from './input.ts';
import { type PadPage, webPad } from './pad.ts';
import { isControl } from './targets.ts';

/** What the input reads from the page. */
export type InputPage = PadPage & Pick<Window, 'innerWidth'>;

/** What the input reads from and does to the game's container. */
export type InputContainer = Pick<
  HTMLElement,
  | 'addEventListener'
  | 'removeEventListener'
  | 'getBoundingClientRect'
  | 'setPointerCapture'
  | 'hasPointerCapture'
  | 'releasePointerCapture'
> & {
  readonly style: Pick<
    CSSStyleDeclaration,
    'getPropertyValue' | 'setProperty' | 'removeProperty'
  >;
};

/**
 * Touches that start this close to a side edge of the screen, in CSS px,
 * have their default prevented: on iOS that edge swipe is the browser's
 * back and forward gesture, which would leave the game mid-run.
 */
export const EDGE_GUARD_PX = 20;

/** The DOM events that count as user activation, which audio unlock needs. */
const GESTURES = [
  'pointerdown',
  'pointerup',
  'touchend',
  'click',
  'keydown',
] as const;

/** Styles the container wears while the platform owns it. */
const CONTAINER_STYLE: readonly (readonly [string, string])[] = [
  ['touch-action', 'none'],
  ['user-select', 'none'],
  ['-webkit-user-select', 'none'],
  ['-webkit-touch-callout', 'none'],
];

/** True when one of `touches` starts within EDGE_GUARD_PX of a side edge of a `width` px screen. */
export function atSideEdge(
  touches: ArrayLike<Pick<Touch, 'clientX'>>,
  width: number,
): boolean {
  for (let index = 0; index < touches.length; index += 1) {
    const x = touches[index]?.clientX;
    if (x !== undefined && (x < EDGE_GUARD_PX || x > width - EDGE_GUARD_PX))
      return true;
  }
  return false;
}

/** What setPointerCapture throws for a pointer the browser has already ended or cancelled. */
const LOST_POINTER = new Set(['NotFoundError', 'InvalidStateError']);

/** The container's pointer capture; a pointer the browser already ended cannot be captured. */
function captureOf(container: InputContainer): Capture {
  return {
    take(pointerId) {
      try {
        container.setPointerCapture(pointerId);
      } catch (error) {
        if (error instanceof DOMException && LOST_POINTER.has(error.name))
          return false;
        throw error;
      }
      return container.hasPointerCapture(pointerId);
    },
    release(pointerId) {
      if (container.hasPointerCapture(pointerId))
        container.releasePointerCapture(pointerId);
    },
  };
}

/** Puts CONTAINER_STYLE on `container` until `scope` ends, then restores what was there. */
function styleContainer(container: InputContainer, scope: Scope): void {
  const { style } = container;
  const before = CONTAINER_STYLE.map(
    ([name]) => [name, style.getPropertyValue(name)] as const,
  );
  for (const [name, value] of CONTAINER_STYLE) style.setProperty(name, value);
  scope.onDispose(() => {
    for (const [name, value] of before)
      if (value === '') style.removeProperty(name);
      else style.setProperty(name, value);
  });
}

function handleGesture(
  input: WebInput,
  ports: InputPorts,
  kind: (typeof GESTURES)[number],
  event: Event,
) {
  if (ports.shell?.lifecycle?.visibility === 'hidden') {
    event.stopImmediatePropagation();
    return;
  }
  // A screen can call button.click() from a gamepad sample. It grants no browser activation.
  if (kind !== 'click' || event.isTrusted) input.gesture(kind);
}

/** Window listeners: every gesture first (capture phase), then keys after the page's own handlers. */
function wireWindow(
  page: InputPage,
  input: WebInput,
  scope: Scope,
  ports: InputPorts,
): void {
  const gestures = GESTURES.map(
    (kind) =>
      [
        kind,
        (event: Event) => handleGesture(input, ports, kind, event),
      ] as const,
  );
  const keyDown = (event: KeyboardEvent) =>
    input.keyDown(event, ports.shell?.embedded);
  const keyUp = (event: KeyboardEvent) =>
    input.keyUp(event.code, event.timeStamp);
  const early = { capture: true, passive: true };
  for (const [kind, fn] of gestures) page.addEventListener(kind, fn, early);
  page.addEventListener('keydown', keyDown);
  page.addEventListener('keyup', keyUp);
  scope.onDispose(() => {
    for (const [kind, fn] of gestures)
      page.removeEventListener(kind, fn, early);
    page.removeEventListener('keydown', keyDown);
    page.removeEventListener('keyup', keyUp);
  });
}

/** Container listeners: presses, their ends, and the edge guard. */
function wireContainer(
  page: InputPage,
  container: InputContainer,
  input: WebInput,
  scope: Scope,
): void {
  const box = () => container.getBoundingClientRect();
  const down = (event: PointerEvent) => input.pointerDown(event, box());
  const move = (event: PointerEvent) => input.pointerMove(event, box);
  const wheel = (event: WheelEvent) => input.wheel(event, box);
  const mouse = (event: MouseEvent) => input.mouseDefault(event, box);
  const end = (event: PointerEvent) =>
    input.pointerEnd(
      event.pointerId,
      event.timeStamp,
      event.type !== 'pointerup',
    );
  const guard = (event: TouchEvent) => {
    if (isControl(event.target)) return;
    if (atSideEdge(event.changedTouches, page.innerWidth))
      event.preventDefault();
  };
  const ends = ['pointerup', 'pointercancel', 'lostpointercapture'] as const;
  const defaults = ['contextmenu', 'mousedown', 'mouseup', 'auxclick'] as const;
  container.addEventListener('wheel', wheel, { passive: false });
  container.addEventListener('pointerdown', down);
  container.addEventListener('pointermove', move);
  for (const kind of defaults) container.addEventListener(kind, mouse);
  for (const kind of ends) container.addEventListener(kind, end);
  container.addEventListener('touchstart', guard, { passive: false });
  scope.onDispose(() => {
    container.removeEventListener('wheel', wheel);
    container.removeEventListener('pointerdown', down);
    container.removeEventListener('pointermove', move);
    for (const kind of defaults) container.removeEventListener(kind, mouse);
    for (const kind of ends) container.removeEventListener(kind, end);
    container.removeEventListener('touchstart', guard);
  });
}

/** The ports the input works with. */
export interface InputPorts {
  readonly shell?:
    | { readonly lifecycle?: LifecyclePort; readonly embedded?: boolean }
    | undefined;
  readonly lifecycle: LifecyclePort;
  readonly viewport: ViewportPort;
  readonly frames: FramePort;
}

/**
 * The page's input for the game in `container`, until `scope` ends. Holds
 * end at blur, 'hidden' and 'pagehide', and the end of `scope` releases
 * every pointer still captured. While it lasts the container wears
 * `touch-action: none` and no text selection or touch callout.
 */
export function webInput(
  container: InputContainer,
  page: InputPage,
  ports: InputPorts,
  scope: Scope,
): WebInput {
  const press = (action: Json, ms: number, id: number) =>
    input.press(action, ms, id);
  const lift = (id: number, ms: number, cancelled: boolean) =>
    input.lift(id, ms, cancelled);
  const pad = webPad(page, ports.frames, press, scope, ports.lifecycle, lift);
  const input = new WebInput(ports.viewport, captureOf(container), pad);
  styleContainer(container, scope);
  wireWindow(page, input, scope, ports);
  wireContainer(page, container, input, scope);
  scope.onDispose(
    ports.lifecycle.on((event) => {
      if (event === 'blur' || event === 'hidden' || event === 'pagehide')
        input.clear(ports.frames.now());
    }),
  );
  scope.onDispose(() => input.clear());
  return input;
}
