/**
 * FakePlatform: @kiln/platform's Platform made of the device port fakes of
 * ./ports.ts, for host and game tests in node: emit(), resize(), press()
 * and frame() drive it. The fake shares the game's physical chord rules.
 */

import {
  InputChords,
  type ActionChords,
  type PadScreen,
} from '../../../platform/src/index.ts';
import type {
  CapsPort,
  DeviceClass,
  GestureKind,
  Json,
  LifecycleEvent,
  ViewportInfo,
} from '../../../core/src/index.ts';
import {
  FakeCaps,
  FakeFrames,
  FakeHaptics,
  FakeInput,
  FakeKv,
  FakeLifecycle,
  FakeViewport,
} from './ports.ts';

/** A zone of a FakeActionMap, shaped like @kiln/platform's ActionZone. */
export interface FakeActionZone {
  readonly action: Json;
  readonly mousePrimary?: boolean;
  rect(
    viewport: ViewportInfo,
  ): readonly [x: number, y: number, width: number, height: number];
}

/** The action map a FakePlatform is bound to, shaped like @kiln/platform's ActionMap. */
export interface FakeActionMap {
  enabled?(this: void, action: Json): boolean;
  readonly chords?: ActionChords<Json>;
  readonly keys?: Readonly<Record<string, Json>>;
  readonly pause?: readonly string[];
  readonly mouse?: Readonly<Record<number, Json> & { wheel?: Json }>;
  readonly pad?: Readonly<Record<number, Json>>;
  readonly zones?: readonly FakeActionZone[];
}

const PAD_BUTTONS = 17;

function buttonMask(down: readonly number[] | null) {
  let mask = 0;
  for (const button of down ?? [])
    if (button >= 0 && button < PAD_BUTTONS) mask |= 1 << button;
  return mask;
}

/** The platform's input fake: FakeInput plus the map the code under test bound. */
export class FakePlatformInput extends FakeInput<Json> {
  private screen?: PadScreen;
  private readonly held = new Map<number, number>();
  private contacts?: InputChords<Json>;

  /** The latest page screen gets first refusal, including before and after a run. */
  onPad(screen: PadScreen): () => void {
    this.screen = screen;
    return () => {
      if (this.screen === screen) this.screen = undefined;
    };
  }

  /** Samples are synchronous here. Supply a between-frame hold to model a real controller handoff. */
  handoffPad(down?: readonly number[], index = 0): void {
    if (down)
      this.held.set(index, (this.held.get(index) ?? 0) | buttonMask(down));
  }

  override press(
    action: Json,
    atMs: number,
    kind: GestureKind = 'pointerdown',
  ) {
    if (this.map?.enabled?.(action) === false) return this.gesture(kind);
    super.press(action, atMs, kind);
  }

  /** Sample one standard controller without a page gesture. A null sample disconnects that device. */
  samplePad(down: readonly number[] | null, atMs: number, index = 0): void {
    const mask = buttonMask(down);
    const previous = this.held.get(index) ?? 0;
    if (mask === previous) return;
    const pressed = mask & ~previous;
    const released = previous & ~mask;
    if (mask) this.held.set(index, mask);
    else this.held.delete(index);
    let all = 0;
    for (const held of this.held.values()) all |= held;
    const cancelled = down === null;
    const taken =
      this.screen?.(pressed, all, [
        { index, pressed, released, atMs, cancelled },
      ]) ?? false;
    this.releasePad(released, atMs, taken || cancelled, index);
    if (!taken && pressed) this.pressPad(pressed, atMs, index);
  }

  private pressPad(edges: number, atMs: number, index: number) {
    const mapped = this.map?.pad;
    for (let button = 0; button < PAD_BUTTONS; button++) {
      const action = mapped?.[button];
      if (
        action !== undefined &&
        (edges & (1 << button)) !== 0 &&
        this.map?.enabled?.(action) !== false
      ) {
        const interruption = this.contacts?.interruption(atMs);
        if (interruption !== undefined) this.actions.emit(interruption, atMs);
        this.actions.emit(
          this.contacts
            ? this.contacts.press(PAD_BUTTONS * index + button, action, atMs)
            : action,
          atMs,
        );
      }
    }
  }

  private releasePad(
    lifts: number,
    atMs: number,
    cancelled: boolean,
    index: number,
  ) {
    if (!this.contacts) return;
    for (let button = 0; button < PAD_BUTTONS; button++) {
      if ((lifts & (1 << button)) === 0) continue;
      const action = this.contacts.release(
        PAD_BUTTONS * index + button,
        cancelled,
      );
      if (action !== undefined) this.actions.emit(action, atMs);
    }
  }

  /** The map bound last; null before any bind(). */
  map: FakeActionMap | null = null;

  /** Records `map`; presses still come only from the test. */
  bind(map: FakeActionMap): void {
    this.map = map;
    this.contacts = map.chords && new InputChords(map.chords);
  }
}

/** How a FakePlatform starts. */
export interface FakePlatformOptions {
  /** The page clock, in ms (default 0). */
  readonly startMs?: number;
  /** The container (default 1280 × 720 at DPR 1, no insets). */
  readonly viewport?: Partial<ViewportInfo>;
  /** The device (default a desktop: fine pointer, no touch). */
  readonly caps?: Partial<CapsPort>;
  /** Text already in storage, by key. */
  readonly stored?: Readonly<Record<string, string>>;
  /** The class the budget goes by (default 'desktop'); give 'mobile' with phone caps. */
  readonly deviceClass?: DeviceClass;
}

/** A page for node tests: every port a fake the test drives. */
export class FakePlatform {
  readonly frames: FakeFrames;
  readonly lifecycle = new FakeLifecycle();
  readonly viewport: FakeViewport;
  readonly input = new FakePlatformInput();
  readonly kv: FakeKv;
  readonly haptics = new FakeHaptics();
  readonly caps: FakeCaps;
  readonly deviceClass: DeviceClass;
  /** How many times dispose() ran. */
  disposals = 0;

  /** A page as `options` describe it. */
  constructor(options: FakePlatformOptions = {}) {
    this.frames = new FakeFrames(options.startMs);
    this.viewport = new FakeViewport(options.viewport);
    this.kv = new FakeKv(options.stored);
    this.caps = new FakeCaps(options.caps);
    this.deviceClass = options.deviceClass ?? 'desktop';
  }

  /** A lifecycle change, as FakeLifecycle.emit delivers it. */
  emit(event: LifecycleEvent): void {
    this.lifecycle.emit(event);
  }

  /** A resize, rotation or ratio change of the container. */
  resize(change: Partial<ViewportInfo>): void {
    this.viewport.resize(change);
  }

  /** The player presses `action` at `atMs`: its gesture first, as on the page. */
  press(action: Json, atMs: number, kind?: GestureKind): void {
    this.input.press(action, atMs, kind);
  }

  /** One display frame stamped `ms` (default: one 60 Hz frame on). */
  frame(ms?: number): void {
    this.frames.frame(ms);
  }

  /** Counts the disposal; the fakes keep working so a test can see what came after. */
  dispose(): void {
    this.disposals += 1;
  }
}
