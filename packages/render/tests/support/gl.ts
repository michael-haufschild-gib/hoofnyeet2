/**
 * A page for node tests of the render host: canvases on a fake WebGL2
 * driver that real Pixi renders through, a container the host appends to,
 * and a loader's worth of pictures as fake bitmaps. The driver counts what
 * the host makes the GPU hold and upload, and loses and restores contexts
 * the way WEBGL_lose_context does.
 */

import { defineCatalog } from '../../../assets/src/index.ts';
import { FakeBitmap as FileBitmap } from '../../../testkit/src/index.ts';
import { DOMAdapter } from 'pixi.js';
import { type Fake2D, fake2D, FakeFonts } from './canvas2d.ts';

/** The WebGL constants the host and Pixi branch on; every other one is 1. */
const CONSTANTS: Record<string, number> = {
  MAX_TEXTURE_IMAGE_UNITS: 0x8872,
  LINK_STATUS: 0x8b82,
  COMPILE_STATUS: 0x8b81,
  TEXTURE_2D: 0x0de1,
};

/** What a page's canvases answer to getContext. */
export interface Driver {
  /** False: getContext('webgl2') is null on every canvas made from now. */
  webgl2: boolean;
  /** False: getContext('webgl') is null too. */
  webgl1: boolean;
  /** MAX_TEXTURE_IMAGE_UNITS of contexts made from now. */
  units: number;
}

/** One fake WebGL context: its texture count and upload log. */
export class FakeGL {
  lost = false;
  /** Textures created and not deleted. */
  textures = 0;
  /** Bytes of each texImage2D or texSubImage2D that carried a picture. */
  readonly uploads: number[] = [];
  /** loseContext() calls on this context. */
  losses = 0;
  /** False: every program fails LINK_STATUS. */
  links = true;
  /** The source of every shader compiled, in order. */
  readonly sources: string[] = [];
  /** Called after each picture upload, with how many there were. */
  afterUpload: ((count: number) => void) | null = null;
  readonly canvas: FakeCanvas;
  private readonly units: number;

  constructor(canvas: FakeCanvas, driver: Driver) {
    this.canvas = canvas;
    this.units = driver.units;
  }

  getParameter(name: number): number {
    return name === CONSTANTS.MAX_TEXTURE_IMAGE_UNITS ? this.units : 8;
  }

  getShaderParameter(): boolean {
    return true;
  }

  getProgramParameter(_program: unknown, name: number): boolean | number {
    return name === CONSTANTS.LINK_STATUS ? this.links : 0;
  }

  getProgramInfoLog(): string {
    return '';
  }

  getShaderInfoLog(): string {
    return '';
  }

  getShaderSource(): string {
    return '';
  }

  shaderSource(_shader: unknown, source: string): void {
    this.sources.push(source);
  }

  getShaderPrecisionFormat(): { precision: number } {
    return { precision: 23 };
  }

  getContextAttributes(): { stencil: boolean } {
    return { stencil: true };
  }

  isContextLost(): boolean {
    return this.lost;
  }

  createTexture(): object {
    this.textures += 1;
    return {};
  }

  deleteTexture(): void {
    this.textures -= 1;
  }

  texImage2D(...args: unknown[]): void {
    this.record(args.at(-1));
  }

  texSubImage2D(...args: unknown[]): void {
    this.record(args.at(-1));
  }

  getExtension(name: string): object | null {
    if (name !== 'WEBGL_lose_context') return null;
    return {
      loseContext: () => this.lose(),
      restoreContext: () => this.restore(),
    };
  }

  /** Loses the context and fires webglcontextlost, as loseContext() does. */
  lose(): void {
    this.losses += 1;
    if (this.lost) return;
    this.lost = true;
    this.canvas.dispatchEvent(
      new Event('webglcontextlost', { cancelable: true }),
    );
  }

  /** Restores it and fires webglcontextrestored. */
  restore(): void {
    if (!this.lost) return;
    this.lost = false;
    this.canvas.dispatchEvent(new Event('webglcontextrestored'));
  }

  private record(pixels: unknown): void {
    if (pixels instanceof FakeBitmap || pixels instanceof FileBitmap) {
      if (pixels.width === 0)
        throw new Error('a closed bitmap was uploaded (InvalidStateError)');
      this.uploads.push(pixels.width * pixels.height * 4);
      this.afterUpload?.(this.uploads.length);
    }
  }
}

/** A WebGL1 context: Pixi tells the versions apart with instanceof. */
export class FakeGL1 extends FakeGL {}

/** Any method the fake does not define does nothing; any constant is 1 unless named above. */
function driven(gl: FakeGL): FakeGL {
  return new Proxy(gl, {
    get(target, key) {
      const value: unknown = Reflect.get(target, key);
      if (value !== undefined || typeof key !== 'string') return value;
      if (/^[A-Z][A-Z0-9_]*$/.test(key)) return CONSTANTS[key] ?? 1;
      return () => undefined;
    },
  });
}

/** A canvas element: getContext as the driver allows, the same context every call. */
export class FakeCanvas extends EventTarget {
  width = 300;
  height = 150;
  readonly style: Record<string, string> = {};
  parent: FakeContainer | null = null;
  context: FakeGL | null = null;
  private text: Fake2D | null = null;
  private readonly driver: Driver;

  constructor(driver: Driver) {
    super();
    this.driver = driver;
  }

  getContext(kind: string): FakeGL | Fake2D | null {
    if (kind === '2d') return (this.text ??= fake2D(this));
    if (this.context !== null) return this.context;
    if (kind === 'webgl2' && this.driver.webgl2)
      this.context = driven(new FakeGL(this, this.driver));
    if (kind === 'webgl' && this.driver.webgl1)
      this.context = driven(new FakeGL1(this, this.driver));
    return this.context;
  }

  remove(): void {
    this.parent?.removeChild(this);
  }

  toBlob(done: (blob: Blob | null) => void): void {
    done(new Blob([PNG_SIGNATURE, new Uint8Array([this.width, this.height])]));
  }
}

/** The first bytes of every PNG. */
export const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

/** The host's container: it holds canvases. */
export class FakeContainer {
  readonly children: FakeCanvas[] = [];
  readonly clientWidth: number;
  readonly clientHeight: number;
  readonly ownerDocument: FakeDocument;

  constructor(doc: FakeDocument, width: number, height: number) {
    this.ownerDocument = doc;
    this.clientWidth = width;
    this.clientHeight = height;
  }

  appendChild(canvas: FakeCanvas): FakeCanvas {
    canvas.parent = this;
    this.children.push(canvas);
    return canvas;
  }

  removeChild(canvas: FakeCanvas): FakeCanvas {
    const index = this.children.indexOf(canvas);
    if (index >= 0) this.children.splice(index, 1);
    canvas.parent = null;
    return canvas;
  }
}

/** A document that makes canvases on the driver, and remembers each. */
export class FakeDocument {
  readonly canvases: FakeCanvas[] = [];
  readonly fonts = new FakeFonts();
  readonly defaultView: { devicePixelRatio: number };
  readonly driver: Driver;

  constructor(driver: Driver, dpr: number) {
    this.driver = driver;
    this.defaultView = { devicePixelRatio: dpr };
  }

  createElement(tag: string): FakeCanvas | Record<string, unknown> {
    if (tag !== 'canvas') return { style: {}, appendChild() {}, remove() {} };
    const canvas = new FakeCanvas(this.driver);
    this.canvases.push(canvas);
    return canvas;
  }
}

/** A decoded picture; close() leaves it 0 by 0, as ImageBitmap's does. */
export class FakeBitmap {
  w: number;
  h: number;
  closed = false;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
  }

  get width(): number {
    return this.closed ? 0 : this.w;
  }

  get height(): number {
    return this.closed ? 0 : this.h;
  }

  close(): void {
    this.closed = true;
  }
}

/** The test catalog: a 6 MB backdrop, 2 MB stand pieces, faces, and a sound. */
export const catalog = defineCatalog({
  images: {
    faces: { url: '/arcade/faces.webp', bytes: 70_510, w: 576, h: 384 },
    sky: { url: '/farm/sky.webp', bytes: 300_000, w: 1672, h: 941 },
    crowd: { url: '/farm/crowd.webp', bytes: 90_000, w: 1024, h: 512 },
    fence: { url: '/farm/fence.webp', bytes: 80_000, w: 1024, h: 512 },
    flag: { url: '/farm/flag.webp', bytes: 70_000, w: 1024, h: 512 },
  },
  sounds: {
    kick: {
      url: '/audio/kick.mp3',
      bytes: 5000,
      samples: 13_230,
      rate: 22_050,
      channels: 1,
      delaySamples: 1105,
      paddingSamples: 65,
    },
  },
  fonts: {},
  groups: {
    title: ['faces', 'kick'],
    farm: ['sky', 'crowd', 'faces'],
    stands: ['crowd', 'fence', 'flag'],
  },
  sizes: {
    title: { gpu: 0, imageCopies: 0, audio: 0, encodedAudio: 0 },
    farm: { gpu: 0, imageCopies: 0, audio: 0, encodedAudio: 0 },
    stands: { gpu: 0, imageCopies: 0, audio: 0, encodedAudio: 0 },
  },
});

/** A picture id of the test catalog. */
export type TestId = keyof typeof catalog.entries;
/** A group of the test catalog. */
export type TestGroup = keyof typeof catalog.groups;

/**
 * What an AssetLoader that loaded every group offers the host: each
 * picture's bitmap until it is closed, and redecode(), which counts calls,
 * shares one decode between concurrent callers as the loader does, and
 * can be held to finish later.
 */
export class FakePictures {
  readonly bitmaps = new Map<TestId, FakeBitmap>();
  readonly redecoded: TestId[] = [];
  /** While set, redecode waits for release(). */
  hold = false;
  private held: (() => void)[] = [];
  private readonly decoding = new Map<TestId, Promise<ImageBitmap>>();

  constructor() {
    for (const [id, entry] of Object.entries(catalog.entries))
      if (entry.kind === 'image' && isId(id))
        this.bitmaps.set(id, new FakeBitmap(entry.w, entry.h));
  }

  bitmap(id: TestId): ImageBitmap | null {
    const bitmap = this.bitmaps.get(id);
    return bitmap === undefined || bitmap.closed ? null : asBitmap(bitmap);
  }

  redecode(id: TestId): Promise<ImageBitmap> {
    this.redecoded.push(id);
    const running = this.decoding.get(id);
    if (running !== undefined) return running;
    const decode = this.decode(id).finally(() => this.decoding.delete(id));
    this.decoding.set(id, decode);
    return decode;
  }

  private async decode(id: TestId): Promise<ImageBitmap> {
    if (this.hold) await new Promise<void>((go) => this.held.push(go));
    const known = this.bitmaps.get(id);
    if (known === undefined) throw new Error(`${id} is no picture`);
    if (!known.closed) return asBitmap(known);
    const fresh = new FakeBitmap(known.w, known.h);
    this.bitmaps.set(id, fresh);
    return asBitmap(fresh);
  }

  /** Lets every held redecode finish. */
  release(): void {
    this.hold = false;
    for (const go of this.held.splice(0)) go();
  }
}

function isId(id: string): id is TestId {
  return Object.hasOwn(catalog.entries, id);
}

/** A fake bitmap typed as the ImageBitmap Pixi uploads. */
export function asBitmap(bitmap: FakeBitmap): ImageBitmap {
  return bitmap as unknown as ImageBitmap;
}

/** A page: its driver, document and the container a host goes in. */
export interface Page {
  readonly driver: Driver;
  readonly doc: FakeDocument;
  readonly container: FakeContainer;
  /** The container typed as the element createRenderHost takes. */
  readonly element: HTMLElement;
}

/** A page of `width` by `height` CSS px at `dpr`, its canvases on a fresh driver. */
export function fakePage(width = 800, height = 450, dpr = 3): Page {
  const driver: Driver = { webgl2: true, webgl1: true, units: 16 };
  const doc = new FakeDocument(driver, dpr);
  const container = new FakeContainer(doc, width, height);
  return {
    driver,
    doc,
    container,
    element: container as unknown as HTMLElement,
  };
}

/** The context of `canvas`, which must have one. */
export function glOf(canvas: unknown): FakeGL {
  if (!(canvas instanceof FakeCanvas) || canvas.context === null)
    throw new Error('the canvas has no fake context');
  return canvas.context;
}

class Legacy {}

DOMAdapter.set({
  createCanvas: () =>
    new FakeCanvas(fakePage().driver) as unknown as HTMLCanvasElement,
  createImage: () => ({}) as HTMLImageElement,
  getCanvasRenderingContext2D: () =>
    Legacy as unknown as typeof CanvasRenderingContext2D,
  getWebGLRenderingContext: () =>
    FakeGL1 as unknown as typeof WebGLRenderingContext,
  getNavigator: () => ({ userAgent: 'node', gpu: null }),
  getBaseUrl: () => 'http://localhost/',
  getFontFaceSet: () => null,
  fetch: () => Promise.reject(new Error('render tests fetch nothing')),
  parseXML: () => {
    throw new Error('render tests parse no XML');
  },
});

Object.assign(globalThis, {
  document: new FakeDocument(fakePage().driver, 1),
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => undefined,
});
