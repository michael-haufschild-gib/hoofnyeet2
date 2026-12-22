/**
 * webPlatform: every device port of the page, made once for the game's
 * container and disposed together.
 */

import {
  type CapsPort,
  createScope,
  type DeviceClass,
  type FramePort,
  type HapticsPort,
  type KvPort,
  type LifecyclePort,
  type LifecycleEvent,
  type Scope,
  type Signal,
  type ThermalState,
  type ViewportPort,
} from '@kiln/core';
import { classifyDevice, webCaps, webHaptics } from './device.ts';
import { webFrames } from './frames.ts';
import type { PlatformInput } from './input.ts';
import { webKv } from './kv.ts';
import { webLifecycle } from './lifecycle.ts';
import { Listeners } from './listeners.ts';
import { webViewport } from './viewport.ts';
import { webInput } from './wire.ts';

/** What the page offers a game: its device ports, the device's class and their common end. */
export interface Platform {
  readonly frames: FramePort;
  readonly lifecycle: LifecyclePort;
  /** An embedded player also stops pending media during a host interruption. */
  readonly suspendMedia?: LifecyclePort;
  readonly viewport: ViewportPort;
  readonly input: PlatformInput;
  readonly kv: KvPort;
  readonly haptics: HapticsPort;
  readonly caps: CapsPort;
  /** Installed games can supply a cached OS advisory. No sensor access from the render loop. */
  readonly thermal?: Signal<ThermalState>;
  /** Explicit OS energy-saving preference, independent of temperature. */
  readonly powerSaving?: Signal<boolean>;
  /** The class the memory budget and the first tier go by (classifyDevice of caps). */
  readonly deviceClass: DeviceClass;
  /**
   * Removes every listener, frame request, pointer capture, probe and style
   * the platform added to the page; the ports fall silent. Once is enough.
   */
  dispose(): void;
}

type Shell =
  | (Partial<Pick<Platform, 'kv' | 'lifecycle'>> & { embedded?: false })
  | (Pick<Platform, 'kv' | 'lifecycle'> & { embedded: true });

// The frame can remain visible while the enclosing player is interrupted.
// The shell outlives an individual game host and may replace it after retry.
function embeddedLife(shell: LifecyclePort, scope: Scope): LifecyclePort {
  const listeners = new Listeners<[LifecycleEvent]>('embedded lifecycle');
  scope.onDispose(shell.on((event) => listeners.emit(event)));
  return {
    get visibility() {
      return shell.visibility;
    },
    on: (fn) => listeners.add(fn),
  };
}

/**
 * The page's ports for the game drawn in `container`, the element whose
 * box the viewport measures and whose zones take presses. One per page:
 * it is the only code that listens to the window and the document, reads
 * storage and the navigator, and requests animation frames.
 */
export function webPlatform(container: HTMLElement, shell?: Shell): Platform {
  const scope = createScope('platform');
  try {
    const lifecycle = shell?.embedded
      ? embeddedLife(shell.lifecycle, scope)
      : webLifecycle(window, scope, shell?.lifecycle);
    const frames = webFrames(window, lifecycle, scope);
    const viewport = webViewport(container, window, frames, scope);
    const input = webInput(
      container,
      window,
      { lifecycle, viewport, frames, shell },
      scope,
    );
    const device = webCaps(window);
    const caps: CapsPort = shell?.embedded
      ? Object.freeze({ ...device, vibration: 'none' })
      : device;
    return {
      frames,
      lifecycle,
      ...(shell?.embedded && { suspendMedia: lifecycle }),
      viewport,
      input,
      kv: shell?.kv ?? webKv(window, scope),
      haptics: shell?.embedded
        ? { pulse: () => undefined }
        : webHaptics(window, () => input.activated),
      caps,
      deviceClass: classifyDevice(caps),
      dispose: () => scope.dispose(),
    };
  } catch (error) {
    scope.dispose();
    throw error;
  }
}
