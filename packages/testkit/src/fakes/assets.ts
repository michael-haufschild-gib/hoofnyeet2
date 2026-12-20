/**
 * The fake of @kiln/assets#MediaPort: FakeMedia answers requests from a
 * table of URLs, decodes the pictures fakePicture() encodes into FakeBitmaps
 * and records the font faces it is given, so the real AssetLoader runs in
 * node. A test can hold requests or decodes to see what runs at once, and
 * every URL requested is listed in order.
 */

import type { Frame } from '../../../assets/src/index.ts';

/**
 * How FakeMedia answers one request: bytes (status 200), an HTTP status
 * with an empty body, 'offline' (no response: fetch rejects with a
 * TypeError, as a browser does) or 'hang' (no answer until the request
 * aborts).
 */
export type FakeReply = Uint8Array<ArrayBuffer> | number | 'offline' | 'hang';

/** The first bytes of every fakePicture: "KPIC". */
const PICTURE_MAGIC = [0x4b, 0x50, 0x49, 0x43];

/** The first bytes of every fakeFont, as of a WOFF2 file: "wOF2". */
const FONT_MAGIC = [0x77, 0x4f, 0x46, 0x32];

/** True when `bytes` starts with `magic`. */
function startsWith(bytes: Uint8Array, magic: readonly number[]): boolean {
  return magic.every((byte, index) => bytes[index] === byte);
}

/**
 * The bytes of a `w` × `h` px picture that FakeMedia decodes: the magic,
 * then w and h as big-endian 16-bit numbers, padded with zeros to `size`
 * bytes (8 at least).
 */
export function fakePicture(
  w: number,
  h: number,
  size = 8,
): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(Math.max(8, size));
  bytes.set(PICTURE_MAGIC);
  new DataView(bytes.buffer).setUint16(4, w);
  new DataView(bytes.buffer).setUint16(6, h);
  return bytes;
}

/** The bytes of a font face that FakeMedia accepts: the WOFF2 magic, padded with zeros to `size` bytes. */
export function fakeFont(size = 16): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(Math.max(4, size));
  bytes.set(FONT_MAGIC);
  return bytes;
}

/** An ImageBitmap of the fake decoder; close() makes it 0 by 0, as a closed bitmap reads. */
export class FakeBitmap implements ImageBitmap {
  width: number;
  height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  /** True until close(). */
  get open(): boolean {
    return this.width > 0;
  }

  close(): void {
    this.width = 0;
    this.height = 0;
  }
}

/** The rejection of an aborted request, as fetch gives it. */
function abortError(): DOMException {
  return new DOMException('This operation was aborted', 'AbortError');
}

/** Work parked until its door opens, unless its signal aborts first. */
class Door {
  private mode: 'open' | 'held' = 'open';
  private parked: (() => void)[] = [];

  /** How many waits are parked behind the door. */
  get waiting(): number {
    return this.parked.length;
  }

  hold(): void {
    this.mode = 'held';
  }

  /** Opens the door: every parked wait goes on, in order, and later ones go straight through. */
  open(): void {
    this.mode = 'open';
    const parked = this.parked;
    this.parked = [];
    for (const go of parked) go();
  }

  /** Resolves once the door is open; rejects with an AbortError if `signal` aborts first. */
  pass(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.reject(abortError());
    if (this.mode === 'open') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const go = () => {
        signal?.removeEventListener('abort', stop);
        resolve();
      };
      const stop = () => {
        this.parked = this.parked.filter((other) => other !== go);
        reject(abortError());
      };
      signal?.addEventListener('abort', stop, { once: true });
      this.parked.push(go);
    });
  }
}

/** A promise that rejects with an AbortError when `signal` aborts, and never resolves. */
function untilAborted(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (signal.aborted) reject(abortError());
    else
      signal.addEventListener('abort', () => reject(abortError()), {
        once: true,
      });
  });
}

/** One font face addFont registered. */
export interface FakeFace {
  readonly family: string;
  readonly weight: string;
  readonly bytes: number;
}

/**
 * The MediaPort fake. A URL answers with its route's replies in turn, the
 * last one repeating; a URL with no route answers 404.
 */
export class FakeMedia {
  /** Every URL requested, in order. */
  readonly requests: string[] = [];
  /** Every bitmap decodeImage made, open or closed, in order. */
  readonly bitmaps: FakeBitmap[] = [];
  /** Every font face addFont registered, in order; none whose signal aborted first. */
  readonly faces: FakeFace[] = [];
  private readonly routes = new Map<string, FakeReply[]>();
  private readonly requestDoor = new Door();
  private readonly decodeDoor = new Door();

  /** Answers requests for `url` with `replies` in turn; the last one repeats. */
  route(url: string, ...replies: FakeReply[]): this {
    this.routes.set(url, replies);
    return this;
  }

  /** Requests made from now wait unanswered until answerRequests(). */
  holdRequests(): void {
    this.requestDoor.hold();
  }

  /** Answers every waiting request, in order, and later ones at once. */
  answerRequests(): void {
    this.requestDoor.open();
  }

  /** Requests waiting for answerRequests(). */
  get heldRequests(): number {
    return this.requestDoor.waiting;
  }

  /** Decodes started from now wait until finishDecodes(). */
  holdDecodes(): void {
    this.decodeDoor.hold();
  }

  /** Finishes every waiting decode, in order, and later ones at once. */
  finishDecodes(): void {
    this.decodeDoor.open();
  }

  /** Decodes waiting for finishDecodes(). */
  get heldDecodes(): number {
    return this.decodeDoor.waiting;
  }

  /** How many requests `url` has had. */
  requested(url: string): number {
    return this.requests.filter((other) => other === url).length;
  }

  async fetch(url: string, signal: AbortSignal): Promise<Response> {
    const reply = this.reply(url, this.requested(url));
    this.requests.push(url);
    await this.requestDoor.pass(signal);
    if (reply === 'hang') return untilAborted(signal);
    if (reply === 'offline') throw new TypeError('fetch failed');
    if (typeof reply === 'number') return new Response(null, { status: reply });
    return new Response(reply.slice(), { status: 200 });
  }

  async decodeImage(
    bytes: Uint8Array<ArrayBuffer>,
    crop?: Frame,
  ): Promise<ImageBitmap> {
    await this.decodeDoor.pass();
    if (bytes.length < 8 || !startsWith(bytes, PICTURE_MAGIC))
      throw new Error('The source image cannot be decoded.');
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    const bitmap = new FakeBitmap(
      crop?.w ?? view.getUint16(4),
      crop?.h ?? view.getUint16(6),
    );
    this.bitmaps.push(bitmap);
    return bitmap;
  }

  async addFont(
    family: string,
    weight: string,
    bytes: Uint8Array<ArrayBuffer>,
    signal: AbortSignal,
  ): Promise<void> {
    await this.decodeDoor.pass();
    if (!startsWith(bytes, FONT_MAGIC))
      throw new Error('A network error occurred.');
    signal.throwIfAborted();
    this.faces.push({ family, weight, bytes: bytes.length });
  }

  /** The reply to the `index`-th request of `url` (0 first). */
  private reply(url: string, index: number): FakeReply {
    const replies = this.routes.get(url);
    if (replies === undefined || replies.length === 0) return 404;
    return replies[Math.min(index, replies.length - 1)] ?? 404;
  }
}
