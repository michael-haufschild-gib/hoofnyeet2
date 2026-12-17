/**
 * The platform's input: gestures, then the actions their keys, buttons and
 * zones map to, stamped with the event's own time.
 */

import type { GestureKind, InputPort, Json, ViewportPort } from '@kiln/core';
import {
  type ActionMap,
  type BoundMap,
  bindMap,
  COMMAND_KEYS,
  zoneAt,
} from './actions.ts';
import { Listeners } from './listeners.ts';
import { isControl, ownsKey } from './targets.ts';

/** The platform's InputPort, told by the host which action map is in force. */
export interface PlatformInput extends InputPort<Json> {
  /**
   * Maps input through `map` from now on, in place of the map before
   * (none at first: nothing presses an action). Throws as bindMap does.
   */
  bind(map: ActionMap<Json>): void;
}

/** The fields of a keydown the input reads. */
export type KeyDown = Pick<
  KeyboardEvent,
  | 'code'
  | 'repeat'
  | 'ctrlKey'
  | 'metaKey'
  | 'altKey'
  | 'isComposing'
  | 'defaultPrevented'
  | 'target'
  | 'timeStamp'
  | 'preventDefault'
>;

/** The fields of a pointerdown or pointermove the input reads. */
export type PointerPress = Pick<
  PointerEvent,
  | 'pointerId'
  | 'pointerType'
  | 'button'
  | 'buttons'
  | 'clientX'
  | 'clientY'
  | 'target'
  | 'timeStamp'
>;

/** Where the container's top left corner is, in client px. */
export type ContainerBox = Pick<DOMRect, 'left' | 'top'>;

/** How the input reaches the pointer capture of its container. */
export interface Capture {
  /** Captures `pointerId` to the container; false when the browser would not. */
  take(pointerId: number): boolean;
  /** Releases `pointerId` when the container still holds it. */
  release(pointerId: number): void;
}

/** True for a keydown that belongs to the browser, an input method or the page's UI. */
function passesKey(event: KeyDown): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return true;
  if (event.isComposing || event.defaultPrevented) return true;
  return ownsKey(event.target, event.code);
}

/** A map binding nothing. */
const UNBOUND = bindMap({});

/**
 * The input's state: the bound map, the keys and pointers held, and the
 * listeners. The page's handlers feed it events (see wire.ts); node tests
 * feed it the same fields.
 */
export class WebInput implements PlatformInput {
  /** True once any gesture reached the page: the browser counts the page as activated. */
  activated = false;
  private bound: BoundMap = UNBOUND;
  private readonly keys = new Set<string>();
  private readonly pointers = new Set<number>();
  private readonly gestures = new Listeners<[kind: GestureKind]>(
    'gesture listeners',
  );
  private readonly actions = new Listeners<[action: Json, eventMs: number]>(
    'action listeners',
  );
  private readonly pauses = new Listeners<[]>('pause listeners');
  private readonly viewport: ViewportPort;
  private readonly capture: Capture;
  private readonly rebound: (map: BoundMap) => void;

  /** Input whose zones lay out on `viewport`; `rebound` hears each newly bound map. */
  constructor(
    viewport: ViewportPort,
    capture: Capture,
    rebound: (map: BoundMap) => void,
  ) {
    this.viewport = viewport;
    this.capture = capture;
    this.rebound = rebound;
  }

  bind(map: ActionMap<Json>): void {
    this.bound = bindMap(map);
    this.rebound(this.bound);
  }

  onGesture(fn: (kind: GestureKind) => void): () => void {
    return this.gestures.add(fn);
  }

  /** A gesture of `kind` reached the page. */
  gesture(kind: GestureKind): void {
    this.activated = true;
    this.gestures.emit(kind);
  }

  onAction(fn: (action: Json, eventMs: number) => void): () => void {
    return this.actions.add(fn);
  }

  /** Presses `action` at `eventMs` (a gamepad button, for one). */
  press(action: Json, eventMs: number): void {
    this.actions.emit(action, eventMs);
  }

  onPause(fn: () => void): () => void {
    return this.pauses.add(fn);
  }

  /**
   * A keydown. Chords with Ctrl, Alt or Meta, composing, keys a handler
   * already took and keys a focused field or control owns pass untouched.
   * A mapped key is kept from scrolling; it presses once until its keyup,
   * so repeats, flagged or not, never press.
   */
  keyDown(event: KeyDown): void {
    if (passesKey(event)) return;
    const { keys, pause } = this.bound;
    const pauses = pause.has(event.code);
    if (!pauses && !keys.has(event.code)) return;
    event.preventDefault();
    if (event.repeat || this.keys.has(event.code)) return;
    this.keys.add(event.code);
    if (pauses) this.pauses.emit();
    else this.actions.emit(keys.get(event.code) ?? null, event.timeStamp);
  }

  /**
   * A keyup: its key may press again. Cmd's keyup lets every key press
   * again, as macOS sends no keyup for a key released while Cmd was down.
   */
  keyUp(code: string): void {
    if (COMMAND_KEYS.has(code)) this.keys.clear();
    else this.keys.delete(code);
  }

  /**
   * A pointerdown in the container. A finger, a pen or the main mouse
   * button presses the zone under it, each pointer on its own, held by
   * capture until it ends; a press on a control of the page's UI is the
   * control's.
   */
  pointerDown(event: PointerPress, box: ContainerBox): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (isControl(event.target)) return;
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const zone = zoneAt(this.bound.zones, this.viewport.get(), x, y);
    if (zone === null) return;
    if (this.capture.take(event.pointerId)) this.pointers.add(event.pointerId);
    this.actions.emit(zone.action, event.timeStamp);
  }

  /**
   * A pointermove. A mouse reports its main button going down while
   * another is held only as a move, so that move presses as a pointerdown.
   * `box` is read only then: a plain move costs no layout.
   */
  pointerMove(event: PointerPress, box: () => ContainerBox): void {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    if ((event.buttons & 1) === 1) this.pointerDown(event, box());
  }

  /** A pointer went up, was cancelled or lost its capture. */
  pointerEnd(pointerId: number): void {
    this.pointers.delete(pointerId);
  }

  /** Lets go of every key and pointer held, as when the window loses focus. */
  clear(): void {
    this.keys.clear();
    for (const pointerId of this.pointers) this.capture.release(pointerId);
    this.pointers.clear();
  }
}
