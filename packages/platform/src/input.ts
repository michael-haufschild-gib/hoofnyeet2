/**
 * The platform's input: gestures, then the actions their keys, buttons and
 * zones map to, stamped with the event's own time.
 */

import type {
  GestureKind,
  InputPort,
  Json,
  ViewportInfo,
  ViewportPort,
} from '@kiln/core';
import {
  type ActionMap,
  type BoundMap,
  bindMap,
  COMMAND_KEYS,
  zoneAt,
} from './actions.ts';
import type { BindPad, PadScreen } from './pad.ts';
import { ControllerMirrors, InputChords } from './chords.ts';
import { WheelStrokes } from './wheel.ts';
import { Listeners } from './listeners.ts';
import { isControl, ownsKey, usesNativeArrow } from './targets.ts';

/** The platform's InputPort, told by the host which action map is in force. */
export interface PlatformInput extends InputPort<Json> {
  /**
   * Maps input through `map` from now on, in place of the map before
   * (none at first: nothing presses an action). Throws as bindMap does.
   */
  bind(map: ActionMap<Json>): void;
  /**
   * Watch the standard gamepad even between runs. The low 17 bits are
   * presses and holds by index across pads. During the callback each changed
   * device also supplies its own stamp, presses, lifts and disconnects.
   * Return true to consume this frame before gameplay. The latest screen owns the pad.
   */
  onPad(screen: PadScreen): () => void;
  /** Inherit current holds without pressing anything when a different screen takes the pad. */
  handoffPad(): void;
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

/** The buttons bit for each MouseEvent.button. Middle and secondary swap places. */
const MOUSE_BITS = Array.from({ length: 16 }, (_, i) =>
  i === 1 ? 4 : i === 2 ? 2 : 1 << i,
);
const WHEEL_CONTACT = -1 - MOUSE_BITS.length;

// Only keyboard codes use strings. Map signed DOM pointer ids to unsigned
// contacts so they cannot claim a mouse or pad contact. Capture keeps the raw id.
function pointerContact(id: number) {
  return id >>> 0;
}

type WheelPress = Pick<
  WheelEvent,
  'clientX' | 'clientY' | 'target' | 'preventDefault'
> &
  Parameters<WheelStrokes['read']>[0];

/** Pointer capture can deliver a second button press from outside the game. */
function inside(viewport: ViewportInfo, x: number, y: number): boolean {
  return x >= 0 && x < viewport.width && y >= 0 && y < viewport.height;
}

/**
 * The input's state: the bound map, the keys and pointers held, and the
 * listeners. The page's handlers feed it events (see wire.ts); node tests
 * feed it the same fields.
 */
export class WebInput implements PlatformInput {
  /** True once any gesture reached the page: the browser counts the page as activated. */
  activated = false;
  private bound: BoundMap = UNBOUND;
  private readonly scroll = new WheelStrokes();
  private readonly keys = new Set<string>();
  /** Captured pointer ids and the buttons last held on each. */
  private readonly pointers = new Map<number, number>();
  private readonly gestures = new Listeners<[kind: GestureKind]>(
    'gesture listeners',
  );
  private readonly actions = new Listeners<[action: Json, eventMs: number]>(
    'action listeners',
  );
  private readonly pauses = new Listeners<[]>('pause listeners');
  private readonly viewport: ViewportPort;
  private readonly capture: Capture;
  private readonly rebound: BindPad;
  private screen?: PadScreen;
  private chords?: InputChords<Json>;
  private readonly mirrors = new ControllerMirrors<Json>();

  /** Input whose zones lay out on `viewport`; `rebound` hears each newly bound map. */
  constructor(viewport: ViewportPort, capture: Capture, rebound: BindPad) {
    this.viewport = viewport;
    this.capture = capture;
    this.rebound = rebound;
  }

  bind(map: ActionMap<Json>): void {
    this.bound = bindMap(map);
    this.scroll.clear();
    this.chords = map.chords && new InputChords(map.chords);
    this.mirrors.clear();
    if (
      this.bound.zones.length === 0 &&
      Object.keys(this.bound.mouse).length === 0
    )
      this.releasePointers();
    this.rebound(this.bound, this.screen);
  }

  onPad(screen: PadScreen): () => void {
    this.screen = screen;
    this.rebound(this.bound, screen);
    return () => {
      if (this.screen !== screen) return;
      this.screen = undefined;
      this.rebound(this.bound);
    };
  }

  handoffPad(): void {
    this.rebound(this.bound, this.screen, 'handoff');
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
  press(action: Json, eventMs: number, id: number): void {
    this.pressOnce(id, action, eventMs, 'pad');
  }

  /** Match controller mirrors only at an identical stamp, never debounce a real rapid kick. */
  private pressOnce(
    id: string | number,
    action: Json,
    ms: number,
    source?: 'key' | 'pad',
  ) {
    if (this.bound.enabled?.(action) === false) return;
    if (
      source &&
      this.screen &&
      this.bound.pad.length > 0 &&
      this.mirrors.mirrored(source, action, ms)
    )
      return;
    const interruption = this.chords?.interruption(ms);
    if (interruption !== undefined) this.actions.emit(interruption, ms);
    this.actions.emit(
      this.chords ? this.chords.press(id, action, ms) : action,
      ms,
    );
  }

  /** Lifts a physical source at its own stamp, even when another shares its action. */
  lift(id: string | number, ms: number, cancelled = false): void {
    const up = this.chords?.release(id, cancelled);
    if (up !== undefined) this.actions.emit(up, ms);
  }

  private cancel(ms: number) {
    const lost = this.chords?.clear();
    if (lost !== undefined) this.actions.emit(lost, ms);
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
  keyDown(event: KeyDown, nativeEscape = false): void {
    if (passesKey(event)) return;
    const { keys, pause } = this.bound;
    const pauses = pause.has(event.code);
    const mapped = pauses || keys.has(event.code);
    if (usesNativeArrow(event.target, event.code, mapped)) {
      // Focus can return to the game before keyup, including on devices without a repeat flag.
      this.keys.add(event.code);
      return;
    }
    if (!mapped) return;
    if (!nativeEscape || event.code !== 'Escape') event.preventDefault();
    if (event.repeat || this.keys.has(event.code)) return;
    this.keys.add(event.code);
    if (pauses) return this.pauses.emit();
    this.pressOnce(
      event.code,
      keys.get(event.code) ?? null,
      event.timeStamp,
      'key',
    );
  }

  /**
   * A keyup: its key may press again. Cmd's keyup lets every key press
   * again, as macOS sends no keyup for a key released while Cmd was down.
   */
  keyUp(code: string, ms = 0): void {
    if (COMMAND_KEYS.has(code)) {
      this.keys.clear();
      this.cancel(ms);
    } else if (this.keys.delete(code)) this.lift(code, ms);
  }

  /** Fingers and pens hit zones. Only a primary mouse click can hit a drawn control. */
  private actionAt(event: PointerPress, box: ContainerBox): Json | undefined {
    const { zones, mouse, primaryZones } = this.bound;
    const viewport = this.viewport.get();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    if (event.pointerType !== 'mouse')
      return zoneAt(zones, viewport, x, y)?.action;
    if (!inside(viewport, x, y)) return undefined;
    if (event.button === 0) {
      const zone = zoneAt(primaryZones, viewport, x, y);
      if (zone !== null) return zone.action;
    }
    return mouse[event.button];
  }

  /** A game's press is captured until it ends. Page controls own their presses. */
  pointerDown(event: PointerPress, box: ContainerBox): void {
    if (isControl(event.target)) return;
    const action = this.actionAt(event, box);
    if (action === undefined) return;
    const id = event.pointerId;
    const captured = this.pointers.has(id) || this.capture.take(id);
    const mouse = event.pointerType === 'mouse';
    if (captured) this.pointers.set(id, mouse ? event.buttons : 0);
    const source = mouse ? -1 - event.button : pointerContact(id);
    this.pressOnce(source, action, event.timeStamp);
    if (!captured) this.lift(source, event.timeStamp, true);
  }

  /** With another button held, presses and releases arrive as moves. Only a new press needs layout. */
  pointerMove(event: PointerPress, box: () => ContainerBox): void {
    if (event.pointerType !== 'mouse') return;
    const bit = MOUSE_BITS[event.button];
    if (bit === undefined) return;
    const held = this.pointers.get(event.pointerId);
    if (held !== undefined) this.pointers.set(event.pointerId, event.buttons);
    if ((event.buttons & bit) === 0)
      return this.lift(-1 - event.button, event.timeStamp);
    if (((held ?? 0) & bit) !== 0) return;
    this.pointerDown(event, box());
  }

  /** Wheel contacts have no up event. Release them at the same timestamp for rolls in either order. */
  wheel(event: WheelPress, box: () => ContainerBox): void {
    const { wheel } = this.bound.mouse;
    if (
      wheel === undefined ||
      this.bound.enabled?.(wheel) === false ||
      isControl(event.target)
    )
      return;
    const { left, top } = box();
    if (!inside(this.viewport.get(), event.clientX - left, event.clientY - top))
      return;
    const stroke = this.scroll.read(event);
    if (stroke === 'pass') return;
    event.preventDefault();
    if (stroke === 'tail') return;
    this.pressOnce(WHEEL_CONTACT, wheel, event.timeStamp);
    this.lift(WHEEL_CONTACT, event.timeStamp);
  }

  /** Bound buttons own their context menu, autoscroll, paste or page navigation on the field. */
  mouseDefault(event: MouseEvent, box: () => ContainerBox): void {
    const { button } = event;
    if (button < 1 || this.bound.mouse[button] === undefined) return;
    if (event.type === 'contextmenu' && button !== 2) return;
    if ('pointerType' in event && event.pointerType !== 'mouse') return;
    if (isControl(event.target)) return;
    const { left, top } = box();
    if (inside(this.viewport.get(), event.clientX - left, event.clientY - top))
      event.preventDefault();
  }

  /** A pointer went up, was cancelled or lost its capture. */
  pointerEnd(pointerId: number, ms = 0, cancelled = false): void {
    const buttons = this.pointers.get(pointerId);
    if (!this.pointers.delete(pointerId) || !this.chords) return;
    if (!buttons) return this.lift(pointerContact(pointerId), ms, cancelled);
    for (let i = 0; i < MOUSE_BITS.length; i++) {
      if (buttons & (MOUSE_BITS[i] ?? 0)) this.lift(-1 - i, ms, cancelled);
    }
  }

  /** Lets go of every key and pointer held, as when the window loses focus. */
  clear(ms = 0): void {
    this.scroll.clear();
    this.cancel(ms);
    this.keys.clear();
    this.mirrors.clear();
    this.releasePointers();
  }

  private releasePointers(): void {
    for (const pointerId of this.pointers.keys())
      this.capture.release(pointerId);
    this.pointers.clear();
  }
}
