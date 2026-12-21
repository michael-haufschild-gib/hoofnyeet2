/**
 * The page under the loader: requests, picture decodes and font faces. The
 * loader is the only code that fetches media, through this port.
 */

import type { LifecyclePort } from '@kiln/core';
import type { Frame } from './catalog.ts';

/** What the loader asks of the page. webMedia() is the page's own; @kiln/testkit fakes it in node. */
export interface MediaPort {
  /** Only embedded loaders keep work dormant until this lifecycle is visible. */
  readonly lifecycle?: LifecyclePort;
  /**
   * Requests `url` and resolves with the response, whatever its status.
   * Rejects when no response comes (offline, refused, reset) and with an
   * AbortError once `signal` aborts, the body read included.
   */
  fetch(url: string, signal: AbortSignal): Promise<Response>;
  /** A fresh bitmap waits while its consumer is unavailable. Rejection cancels it. Restores bypass this wait. */
  readonly beforeBitmap?: () => Promise<void> | undefined;
  /** Decodes a picture from its encoded bytes; rejects on bytes the page cannot decode. */
  decodeImage(
    bytes: Uint8Array<ArrayBuffer>,
    crop?: Frame,
  ): Promise<ImageBitmap>;
  /**
   * Registers a font face from its encoded bytes; once this resolves, text
   * set in `family` at `weight` uses it. Rejects on bytes that are not a
   * font, and with the abort reason once `signal` has aborted, the face then
   * left unregistered: the loader keeps no aborted font, so a later load
   * registers it afresh and the page never holds the face twice.
   */
  addFont(
    family: string,
    weight: string,
    bytes: Uint8Array<ArrayBuffer>,
    signal: AbortSignal,
  ): Promise<void>;
}

/**
 * The page's MediaPort: fetch, createImageBitmap with the browser's default
 * colour conversion and premultiplication (as Pixi decodes), and FontFace
 * added to document.fonts.
 */
export function webMedia(
  beforeBitmap?: MediaPort['beforeBitmap'],
  lifecycle?: LifecyclePort,
): MediaPort {
  // Capacitor's WebKit handler gives a plain local media response status 0.
  // One open-ended range returns a normal 206 with the whole file, preserving HTTP failure handling.
  const bundled =
    globalThis.location?.protocol === 'capacitor:' &&
    globalThis.location.host === 'localhost';
  return {
    beforeBitmap,
    lifecycle,
    fetch: (url, signal) => {
      if (bundled && /^\/[^/\\?#][^?#]*\.mp3(?:[?#]|$)/i.test(url))
        return fetch(url, { signal, headers: { Range: 'bytes=0-' } });
      return fetch(url, { signal });
    },
    decodeImage: (bytes, crop) => {
      const blob = new Blob([bytes]);
      return crop
        ? createImageBitmap(blob, crop.x, crop.y, crop.w, crop.h)
        : createImageBitmap(blob);
    },
    addFont: async (family, weight, bytes, signal) => {
      const face = new FontFace(family, bytes, { weight });
      await face.load();
      signal.throwIfAborted();
      document.fonts.add(face);
    },
  };
}
