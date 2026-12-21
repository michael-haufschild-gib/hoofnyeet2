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
  type ViewportPort,
} from '@kiln/core';
import { classifyDevice, webCaps, webHaptics } from './device.ts';
import { webFrames } from './frames.ts';
import type { PlatformInput } from './input.ts';
import { webKv } from './kv.ts';
import { webLifecycle } from './lifecycle.ts';
import { webViewport } from './viewport.ts';
import { webInput } from './wire.ts';

/** What the page offers a game: its device ports, the device's class and their common end. */
export interface Platform {
  readonly frames: FramePort;
  readonly lifecycle: LifecyclePort;
  readonly viewport: ViewportPort;
  readonly input: PlatformInput;
  readonly kv: KvPort;
  readonly haptics: HapticsPort;
  readonly caps: CapsPort;
  /** The class the memory budget and the first tier go by (classifyDevice of caps). */
  readonly deviceClass: DeviceClass;
  /**
   * Removes every listener, frame request, pointer capture, probe and style
   * the platform added to the page; the ports fall silent. Once is enough.
   */
  dispose(): void;
}

/**
 * The page's ports for the game drawn in `container`, the element whose
 * box the viewport measures and whose zones take presses. One per page:
 * it is the only code that listens to the window and the document, reads
 * storage and the navigator, and requests animation frames.
 */
export function webPlatform(
  container: HTMLElement,
  shell?: Partial<Pick<Platform, 'kv' | 'lifecycle'>>,
): Platform {
  const scope = createScope('platform');
  try {
    const lifecycle = webLifecycle(window, scope, shell?.lifecycle);
    const frames = webFrames(window, lifecycle, scope);
    const viewport = webViewport(container, window, frames, scope);
    const input = webInput(
      container,
      window,
      { lifecycle, viewport, frames },
      scope,
    );
    const caps = webCaps(window);
    return {
      frames,
      lifecycle,
      viewport,
      input,
      kv: shell?.kv ?? webKv(window, scope),
      haptics: webHaptics(window, () => input.activated),
      caps,
      deviceClass: classifyDevice(caps),
      dispose: () => scope.dispose(),
    };
  } catch (error) {
    scope.dispose();
    throw error;
  }
}
