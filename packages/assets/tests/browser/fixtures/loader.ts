import type { FixtureMount } from '../../../../testkit/src/index.ts';
import {
  AssetLoader,
  decodableCopy,
  defineCatalog,
  webMedia,
} from '../../../src/index.ts';

const NONE = { gpu: 0, imageCopies: 0, audio: 0, encodedAudio: 0 };

/**
 * Shipped files of public/, sized as the catalog generator reads them, and
 * one file that is not there. The font registers under a family no
 * stylesheet uses, so only the loader can have added it.
 */
const catalog = defineCatalog({
  images: {
    faces: { url: '/arcade/faces.webp', bytes: 70_510, w: 576, h: 384 },
    wordmark: {
      url: '/arcade/wordmark-816.avif',
      bytes: 63_958,
      w: 816,
      h: 628,
    },
    ghost: { url: '/arcade/kiln-missing.webp', bytes: 1, w: 1, h: 1 },
  },
  sounds: {
    coin: {
      url: '/audio/coin.mp3',
      bytes: 5477,
      samples: 13_230,
      rate: 22_050,
      channels: 1,
      delaySamples: 1105,
      paddingSamples: 65,
    },
    farm: {
      url: '/audio/farm.mp3',
      bytes: 360_847,
      samples: 1_323_000,
      rate: 44_100,
      channels: 2,
      delaySamples: 1105,
      paddingSamples: 695,
    },
  },
  fonts: {
    probe: {
      url: '/fonts/nunito-bold.woff2',
      bytes: 48_796,
      family: 'KilnProbe',
      weight: '700',
    },
  },
  groups: {
    shipped: ['faces', 'wordmark', 'coin', 'farm', 'probe'],
    missing: ['ghost'],
  },
  sizes: { shipped: NONE, missing: NONE },
});

/** Width and height of a bitmap, or null. */
function dims(bitmap: ImageBitmap | null): [number, number] | null {
  return bitmap === null ? null : [bitmap.width, bitmap.height];
}

/**
 * The assets fixture: an AssetLoader over webMedia() on the catalog above.
 * load() loads the shipped group and reads back what the page made of it;
 * redecode() closes the faces bitmap and decodes it again; decode() runs
 * decodeAudioData twice on copies of each sound at its own rate; missing()
 * loads the group whose file is absent; abortedFont() aborts a font face
 * mid-load and counts the faces of its family in document.fonts.
 */
const mount: FixtureMount = () => {
  const loader = new AssetLoader(catalog, webMedia());
  const owner = {};
  const load = (group: 'shipped' | 'missing') =>
    loader.load(group, { owner, signal: new AbortController().signal });
  return {
    async load() {
      const report = await load('shipped');
      const face = [...document.fonts].find((f) => f.family === 'KilnProbe');
      return {
        outcome: report.outcome,
        loaded: report.loaded,
        faces: dims(loader.bitmap('faces')),
        wordmark: dims(loader.bitmap('wordmark')),
        coinBytes: loader.encoded('coin')?.length ?? 0,
        face: face === undefined ? null : [face.weight, face.status],
      };
    },
    async redecode() {
      loader.bitmap('faces')?.close();
      const closed = loader.bitmap('faces');
      const again = await loader.redecode('faces');
      return {
        closed,
        again: dims(again),
        held: loader.bitmap('faces') === again,
      };
    },
    async decode() {
      const lengths: Record<string, number[]> = {};
      for (const id of ['coin', 'farm'] as const) {
        const entry = catalog.entries[id];
        const bytes = loader.encoded(id);
        if (entry.kind !== 'audio' || bytes === null)
          throw new Error(`${id} is not loaded`);
        const context = new OfflineAudioContext(entry.channels, 1, entry.rate);
        const first = await context.decodeAudioData(decodableCopy(bytes));
        const second = await context.decodeAudioData(decodableCopy(bytes));
        lengths[id] = [first.length, second.length, bytes.length];
      }
      return lengths;
    },
    async missing() {
      const report = await load('missing');
      return { outcome: report.outcome, failed: report.failed };
    },
    async abortedFont() {
      const media = webMedia();
      const response = await media.fetch(
        '/fonts/nunito-bold.woff2',
        new AbortController().signal,
      );
      const bytes = new Uint8Array(await response.arrayBuffer());
      const stop = new AbortController();
      const added = media.addFont('KilnAborted', '700', bytes, stop.signal);
      stop.abort();
      const settled = await added.then(
        () => 'added',
        (error: unknown) =>
          error instanceof DOMException ? error.name : String(error),
      );
      const faces = [...document.fonts].filter(
        (f) => f.family === 'KilnAborted',
      );
      return { settled, faces: faces.length };
    },
  };
};

export default mount;
