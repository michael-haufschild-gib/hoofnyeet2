/**
 * Gamepad buttons as actions. One frame reads every connected pad once,
 * even when the page's menus and a live run both want buttons.
 */

import type {
  FramePort,
  Json,
  LifecycleEvent,
  LifecyclePort,
  Scope,
} from '@kiln/core';
import type { BoundMap } from './actions.ts';

/** What the poller reads from the page. */
export type PadPage = Pick<
  Window,
  'addEventListener' | 'removeEventListener'
> & {
  readonly navigator: Partial<Pick<Navigator, 'getGamepads'>>;
};

/** Standard input edges. An optional legend identifies the button markings, never a device ID. */
export type PadChange = Readonly<Omit<Slot, 'held'>>;

/** A screen consumes the whole sample. Read the per-device changes synchronously, before the poller reuses them. */
export type PadScreen = (
  pressed: number,
  held: number,
  changes: readonly PadChange[],
) => boolean;

type PadPress = (action: Json, ms: number, id: number) => void;
type PadLift = (id: number, ms: number, cancelled: boolean) => void;

/** Changing the map alone never discards a press. A new screen can also inherit current holds. */
export type BindPad = (
  map: BoundMap,
  screen?: PadScreen,
  transfer?: 'handoff',
) => void;

const EMPTY: readonly (Gamepad | null)[] = [];
const STANDARD_BUTTONS = 17;
const BUTTON_SLOTS = 1024;

// Reserve the first block of negative contacts for the mouse and wheel.
function contact(key: number) {
  return -BUTTON_SLOTS - key;
}

function sampleTime(pad: Gamepad, ms: number) {
  return pad.timestamp > 0 && pad.timestamp <= ms ? pad.timestamp : ms;
}

/** A blocked iframe can still run with keys and pointers. */
function devices({ navigator }: PadPage) {
  try {
    return navigator.getGamepads?.() ?? EMPTY;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'SecurityError')
      return EMPTY;
    throw error;
  }
}

/** Held buttons are copied because browsers can reuse live Gamepad objects. @hot */
function heldMask(pad: Gamepad) {
  if (pad.mapping !== 'standard' || !pad.connected) return 0;
  let mask = 0;
  for (let i = 0; i < STANDARD_BUTTONS; i += 1)
    if (pad.buttons[i]?.pressed) mask |= 1 << i;
  return mask;
}

interface Slot {
  index: number;
  legend?: 'xbox' | 'deck' | 'playstation';
  held: number;
  pressed: number;
  released: number;
  atMs: number;
  cancelled: boolean;
}

// Firefox puts the USB pair first, Chromium appends Vendor and Product.
// 045e:028e also backs emulated Xbox 360 pads, including Steam Input.
function usbLegend(vendor: string, product: string): Slot['legend'] {
  if (vendor === '28de' && product === '1205') return 'deck';
  if (vendor === '054c' && /^(05c4|09cc|0ba0|0ce6|0df2)$/u.test(product))
    return 'playstation';
  if (
    vendor === '045e' &&
    /^(02d1|02dd|02e0|02e3|02ea|02fd|0b00|0b05|0b12|0b13|0b20|0b22)$/u.test(
      product,
    )
  )
    return 'xbox';
  return undefined;
}

// Standard defines positions only. Unknown devices and virtual bridges
// keep the positional guide, even when a driver advertises an Xbox name.
function padLegend(pad: Gamepad): Slot['legend'] {
  if (!pad.connected || pad.mapping !== 'standard') return;
  const id = pad.id?.toLowerCase();
  if (!id || /virtual|xinput|emulat|vigem|adapter/u.test(id)) return;
  const usb = /\b([\da-f]{4})(?:[-:]|\s+product:\s*)([\da-f]{4})\b/u.exec(id);
  if (usb) return usbLegend(usb[1] ?? '', usb[2] ?? '');
  const name = id.replace(/ \(standard gamepad\)$/u, '');
  if (/^(valve )?steam deck( (built-?in )?controller)?$/u.test(name))
    return 'deck';
  if (
    /^(sony )?(dualsense( edge)?|dualshock 4|playstation [45])( wireless)?( controller)?$/u.test(
      name,
    )
  )
    return 'playstation';
  if (
    /^(microsoft )?xbox( one| series [xs])?( wireless)? controller$/u.test(name)
  )
    return 'xbox';
  return undefined;
}

/** Reads the pads each frame and presses the mapped buttons that went down. */
class PadPoller {
  private buttons: BoundMap['pad'] = [];
  private screen?: PadScreen;
  private readonly slots = new Map<number, Slot>();
  private stop: (() => void) | null = null;
  private readonly held = new Set<number>();
  private readonly page: PadPage;
  private readonly frames: FramePort;
  private readonly press: PadPress;
  private readonly lift?: PadLift;
  private current = 0;
  private readonly changes: Slot[] = [];
  private readonly poll: (ms: number) => void;
  private focused = true;
  private visible = true;

  constructor(
    page: PadPage,
    frames: FramePort,
    press: PadPress,
    lift?: PadLift,
  ) {
    this.page = page;
    this.frames = frames;
    this.press = press;
    this.lift = lift;
    this.poll = (ms) => this.read(ms);
    for (const pad of devices(page)) if (pad) this.connect(pad);
  }

  /** The run can bind or release its map without losing the menu button's hold. */
  bind(buttons: BoundMap['pad'], screen?: PadScreen): void {
    this.buttons = buttons;
    this.screen = screen;
    this.update();
  }

  /** A screen can open between polls. Read held bits now, even if the pad's clock is absent or coarse. */
  handoff() {
    if (!this.slots.size || !this.focused || !this.visible) return;
    const pads = devices(this.page);
    for (const slot of this.slots.values()) {
      const pad = pads[slot.index];
      // Only add holds. The next ordinary poll must still deliver any pending lifts.
      slot.held |= pad?.connected ? heldMask(pad) : -1;
    }
  }

  /** No accidental confirm from a pad plugged in with a button already down. */
  connect(pad: Gamepad): void {
    if (this.slots.has(pad.index)) return;
    const held = this.focused && this.visible ? heldMask(pad) : -1;
    const slot: Slot = {
      index: pad.index,
      held,
      pressed: 0,
      released: 0,
      atMs: 0,
      cancelled: false,
    };
    const legend = padLegend(pad);
    if (legend) slot.legend = legend;
    this.slots.set(pad.index, slot);
    this.update();
  }

  /** A slot can be reused as soon as the device leaves. */
  disconnect(index: number): void {
    const slot = this.slots.get(index);
    const atMs = this.frames.now();
    this.slots.delete(index);
    for (const key of this.held)
      if (Math.floor(key / BUTTON_SLOTS) === index) {
        this.held.delete(key);
        this.lift?.(contact(key), atMs, true);
      }
    this.current = 0;
    for (const slot of this.slots.values())
      if (slot.held > 0) this.current |= slot.held;
    this.changes.length = 0;
    // The last controller used still owns the prompts with all buttons up.
    if (slot && !slot.cancelled) {
      slot.pressed = 0;
      slot.released = Math.max(0, slot.held);
      slot.atMs = atMs;
      slot.cancelled = true;
      this.changes.push(slot);
    }
    this.screen?.(0, this.current, this.changes);
    this.update();
  }

  /** The first sample after a gap establishes holds, never fresh presses. */
  lifecycle(event: LifecycleEvent) {
    if (event === 'blur' || event === 'focus') this.focused = event === 'focus';
    else this.visible = event === 'visible' || event === 'restored';
    if (!this.focused || !this.visible)
      for (const slot of this.slots.values()) slot.held = -1;
    this.update();
  }

  /** Stops reading. */
  close(): void {
    this.stop?.();
    this.stop = null;
  }

  private update(): void {
    const wanted =
      (this.buttons.length > 0 || this.screen !== undefined) &&
      this.slots.size > 0 &&
      this.focused &&
      this.visible;
    if (wanted && this.stop === null)
      this.stop = this.frames.onFrame(this.poll);
    if (!wanted) this.close();
  }

  /**
   * Collect before dispatch. A pause or restart on either pad takes the
   * entire sample, even if its handler replaces the action map.
   * @hot
   */
  private collect(pads: readonly (Gamepad | null)[], ms: number) {
    let all = 0;
    let current = 0;
    let count = 0;
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad) continue;
      const slot = this.slots.get(pad.index);
      if (!slot) continue;
      const down = heldMask(pad);
      current |= down;
      slot.pressed = down & ~slot.held;
      if (slot.held !== -1 && down !== slot.held) {
        slot.released = slot.held & ~down;
        slot.atMs = sampleTime(pad, ms);
        slot.cancelled = !pad.connected;
        this.changes[count++] = slot;
      }
      slot.held = down;
      all |= slot.pressed;
    }
    // Empty frames are frequent. Keep the array storage for the next press.
    if (!count) return -1;
    this.changes.length = count;
    this.current = current;
    return all;
  }

  /** A screen consumes at most one chord. Unclaimed presses keep each pad's timestamp. @hot */
  private read(ms: number): void {
    const pads = devices(this.page);
    const screen = this.screen;
    const edges = screen ? this.collect(pads, ms) : 0;
    if (edges < 0) return;
    const taken = screen?.(edges, this.current, this.changes) ?? false;
    this.releases(pads, ms, taken);
    if (!taken && (!screen || edges)) this.dispatch(pads, ms, screen);
  }

  /** Retire every lift before a press can pair with a stale hold from the same sample. @hot */
  private releases(
    pads: readonly (Gamepad | null)[],
    ms: number,
    cancel: boolean,
  ) {
    if (!this.held.size) return;
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad) this.releasePad(pad, sampleTime(pad, ms), cancel);
    }
  }

  /** Only release contacts delivered to the game, never a menu's press. @hot */
  private releasePad(pad: Gamepad, ms: number, cancel: boolean) {
    // Polling can observe a disconnection before the event, with stale button states.
    const disconnected = pad.connected === false;
    for (let j = 0; j < this.buttons.length; j++) {
      const binding = this.buttons[j];
      if (!binding || (!disconnected && pad.buttons[binding[0]]?.pressed))
        continue;
      const key = pad.index * BUTTON_SLOTS + binding[0];
      if (this.held.delete(key))
        this.lift?.(contact(key), ms, cancel || disconnected);
    }
  }

  /** All screen decisions have settled before the first action is sent. @hot */
  private dispatch(
    pads: readonly (Gamepad | null)[],
    ms: number,
    screen?: PadScreen,
  ) {
    for (let i = 0; i < pads.length; i += 1) {
      const pad = pads[i];
      if (!pad || pad.connected === false) continue;
      const slot = this.slots.get(pad.index);
      if (!slot) continue;
      if (screen) this.readPad(pad, slot.atMs, slot.pressed);
      else this.readPad(pad, sampleTime(pad, ms));
    }
  }

  /** Use the same sample a screen just saw, even for a live Gamepad object. @hot */
  private readPad(pad: Gamepad, stamp: number, edges?: number): void {
    const buttons = this.buttons;
    for (let entry = 0; entry < buttons.length; entry += 1) {
      const mapped = buttons[entry];
      if (!mapped) continue;
      const button = mapped[0];
      const key = pad.index * BUTTON_SLOTS + button;
      const fresh =
        edges === undefined
          ? pad.buttons[button]?.pressed && !this.held.has(key)
          : button < STANDARD_BUTTONS && (edges & (1 << button)) !== 0;
      if (fresh) {
        this.held.add(key);
        this.press(mapped[1], stamp, contact(key));
      }
    }
  }
}

/**
 * Gamepad presses for `press`, read through `frames` until `scope` ends.
 * The returned function binds the buttons of a new map.
 */
export function webPad(
  page: PadPage,
  frames: FramePort,
  press: PadPress,
  scope: Scope,
  lifecycle?: LifecyclePort,
  lift?: PadLift,
): BindPad {
  const poller = new PadPoller(page, frames, press, lift);
  const connected = (event: GamepadEvent) => poller.connect(event.gamepad);
  const disconnected = (event: GamepadEvent) =>
    poller.disconnect(event.gamepad.index);
  if (lifecycle) {
    if (lifecycle.visibility === 'hidden') poller.lifecycle('hidden');
    scope.onDispose(lifecycle.on((event) => poller.lifecycle(event)));
  }
  page.addEventListener('gamepadconnected', connected);
  page.addEventListener('gamepaddisconnected', disconnected);
  scope.onDispose(() => {
    page.removeEventListener('gamepadconnected', connected);
    page.removeEventListener('gamepaddisconnected', disconnected);
    poller.close();
  });
  return (map, screen, transfer) => {
    if (transfer === 'handoff') poller.handoff();
    else poller.bind(map.pad, screen);
  };
}
