/**
 * Gamepad buttons as actions: the Gamepad API has no events for buttons,
 * so the pads are read once per frame while one is connected and the map
 * names a button.
 */

import type { FramePort, Json, Scope } from '@kiln/core';
import type { BoundMap } from './actions.ts';

/** What the poller reads from the page. */
export type PadPage = Pick<
  Window,
  'addEventListener' | 'removeEventListener'
> & {
  readonly navigator: Partial<Pick<Navigator, 'getGamepads'>>;
};

/** Button indexes per pad in the hold keys: more than any layout has. */
const BUTTON_SLOTS = 1024;

/** Reads the pads each frame and presses the mapped buttons that went down. */
class PadPoller {
  private buttons: BoundMap['pad'] = [];
  private connected: number;
  private stop: (() => void) | null = null;
  private readonly held = new Set<number>();
  private readonly page: PadPage;
  private readonly frames: FramePort;
  private readonly press: (action: Json, eventMs: number) => void;
  private readonly poll: (ms: number) => void;

  constructor(
    page: PadPage,
    frames: FramePort,
    press: (action: Json, eventMs: number) => void,
  ) {
    this.page = page;
    this.frames = frames;
    this.press = press;
    this.poll = (ms) => this.read(ms);
    this.connected = this.pads().filter((pad) => pad !== null).length;
  }

  /** Reads `buttons` from now on. */
  bind(buttons: BoundMap['pad']): void {
    this.buttons = buttons;
    this.update();
  }

  /** A pad connected (+1) or disconnected (-1, with its index). */
  count(change: 1 | -1, index: number): void {
    this.connected = Math.max(0, this.connected + change);
    if (change === -1) this.forget(index);
    this.update();
  }

  /** Stops reading. */
  close(): void {
    this.stop?.();
    this.stop = null;
  }

  private pads(): readonly (Gamepad | null)[] {
    const { navigator } = this.page;
    return typeof navigator.getGamepads === 'function'
      ? navigator.getGamepads()
      : [];
  }

  private update(): void {
    const wanted = this.buttons.length > 0 && this.connected > 0;
    if (wanted && this.stop === null)
      this.stop = this.frames.onFrame(this.poll);
    if (!wanted) this.close();
  }

  private forget(index: number): void {
    for (const key of this.held)
      if (Math.floor(key / BUTTON_SLOTS) === index) this.held.delete(key);
  }

  /**
   * One frame's reading: each mapped button seen down after being seen up
   * presses once, stamped with the pad's own sample time when it has one.
   * @hot
   */
  private read(ms: number): void {
    const pads = this.pads();
    for (let slot = 0; slot < pads.length; slot += 1) {
      const pad = pads[slot];
      if (pad !== null && pad !== undefined) this.readPad(pad, ms);
    }
  }

  /**
   * One pad's mapped buttons, stamped with its sample time when that falls
   * by the frame stamp `ms`.
   * @hot
   */
  private readPad(pad: Gamepad, ms: number): void {
    const stamp = pad.timestamp > 0 && pad.timestamp <= ms ? pad.timestamp : ms;
    for (let entry = 0; entry < this.buttons.length; entry += 1) {
      const mapped = this.buttons[entry];
      if (mapped === undefined) continue;
      const key = pad.index * BUTTON_SLOTS + mapped[0];
      if (pad.buttons[mapped[0]]?.pressed !== true) this.held.delete(key);
      else if (!this.held.has(key)) {
        this.held.add(key);
        this.press(mapped[1], stamp);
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
  press: (action: Json, eventMs: number) => void,
  scope: Scope,
): (map: BoundMap) => void {
  const poller = new PadPoller(page, frames, press);
  const connected = (event: GamepadEvent) =>
    poller.count(1, event.gamepad.index);
  const disconnected = (event: GamepadEvent) =>
    poller.count(-1, event.gamepad.index);
  page.addEventListener('gamepadconnected', connected);
  page.addEventListener('gamepaddisconnected', disconnected);
  scope.onDispose(() => {
    page.removeEventListener('gamepadconnected', connected);
    page.removeEventListener('gamepaddisconnected', disconnected);
    poller.close();
  });
  return (map) => poller.bind(map.pad);
}
