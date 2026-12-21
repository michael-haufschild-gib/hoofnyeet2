import type { AssetLoader } from '../../../packages/assets/src/index';
import { coatAt, resultPicture } from './content/coats';
import { furyMediaPath, isMediaPath } from './media';

// Blob URLs can fail to open once WebKit goes offline. Reuse the exact cached bytes.
// Older phones have btoa but no typed-array base64 conversion.
function base64(bytes: Uint8Array & { toBase64?: () => string }) {
  if (bytes.toBase64) return bytes.toBase64();
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

function endings(stop: number) {
  return [
    resultPicture(stop, true, 0),
    ...[0, 1, 2].map((deaths) => resultPicture(stop, false, deaths)),
  ];
}

/** The DOM cannot consume a Pixi texture. Give it local URLs backed by the same download. */
export class FuryPrints {
  private readonly files: AssetLoader;
  private readonly active: () => AbortSignal;
  private reservation: object | null = null;
  private readonly local = new Map<string, string>();

  constructor(files: AssetLoader, active: () => AbortSignal) {
    this.files = files;
    this.active = active;
  }

  /** The title uses public paths. During a run even an offline inventory uses only these local files. */
  readonly get = (path: string) => {
    const known = this.local.get(path);
    if (known) return known;
    const bytes = isMediaPath(path) && this.files.encoded(furyMediaPath(path));
    if (!bytes) throw new Error('[AGENT FIX]: No cached Fury picture ' + path);
    const url = 'data:image/webp;base64,' + base64(bytes);
    this.local.set(path, url);
    return url;
  };

  /** The next coat is known before the player chooses gear. Keep only compressed bytes. */
  reserve(stop: number) {
    if (coatAt(stop) === coatAt(stop - 1)) return null;
    const owner = (this.reservation ??= {});
    const signal = this.active();
    return Promise.all(
      endings(stop).map(async (path) => {
        if (!isMediaPath(path)) return;
        const report = await this.files.loadFile(furyMediaPath(path), 'image', {
          owner,
          signal,
          images: 'encoded',
          priority: 'prefetch',
        });
        if (report.outcome === 'failed')
          throw new Error('Portrait unavailable. Try again.', {
            cause: report.failed[0],
          });
      }),
    );
  }

  /** Again and Quit can leave the offer before any of its pictures are needed. */
  cancelReservation() {
    if (this.reservation) this.files.release(this.reservation);
    this.reservation = null;
  }

  /** Every death can show a new expression. Only the currently playable coat is needed. */
  async prepare(stop: number) {
    const portraits = endings(stop);
    for (const path of this.local.keys()) {
      if (path.startsWith('/arcade/curtain-') && !portraits.includes(path))
        this.local.delete(path);
    }
    // Reserve all four downloads now. Opening one portrait at a time leaves
    // three MiB free for the cast, including during the very first load.
    let previous = Promise.resolve();
    for (const path of portraits) previous = this.portrait(path, previous);
    // All four loads have joined any in-flight transfers before the shop lets go.
    this.cancelReservation();
    await previous;
  }

  private async portrait(path: string, previous: Promise<void>) {
    if (this.local.has(path) || !isMediaPath(path)) return previous;
    const signal = this.active();
    const owner = {};
    try {
      const url = furyMediaPath(path);
      // Start the smallest complete set after the music, ahead of queued
      // effects. The first loading rivet still waits for all four decodes.
      const request = this.files.loadFile(url, 'image', {
        owner,
        signal,
        images: 'encoded',
        priority: 'urgent',
      });
      await previous;
      let report = await request;
      if (!signal.aborted && report.outcome === 'loaded')
        report = await this.files.loadFile(url, 'image', {
          owner,
          signal,
          images: 'open',
          priority: 'urgent',
        });
      if (signal.aborted) return;
      if (report.outcome !== 'loaded')
        throw new Error('Portrait unavailable. Try again.', {
          cause: report.failed[0],
        });
      this.get(path);
    } finally {
      // Only a DOM image uses this one. No GPU upload or retained bitmap.
      this.files.release(owner);
    }
  }

  /** A paused or dead run can still read its pictures until Quit. */
  dispose() {
    this.cancelReservation();
    this.local.clear();
  }
}
