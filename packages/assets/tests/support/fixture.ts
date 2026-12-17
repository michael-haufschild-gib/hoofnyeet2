import {
  FakeMedia,
  fakeFont,
  fakePicture,
} from '../../../testkit/src/index.ts';
import { AssetLoader, defineCatalog } from '../../src/index.ts';

export {
  FakeBitmap,
  FakeMedia,
  fakePicture,
} from '../../../testkit/src/index.ts';

const NO_SIZE = { gpu: 0, imageCopies: 0, audio: 0, encodedAudio: 0 };

/** Ten 4 × 4 px pictures, more than LOAD_POLICY lets run at once. */
const CROWD = Object.fromEntries(
  Array.from({ length: 10 }, (_, index) => [
    `fan-${index}`,
    { url: `/arcade/fan-${index}.webp`, bytes: 8, w: 4, h: 4 },
  ]),
);

/** A small game's catalog: two pictures, a sound, a font and a crowd. */
export const catalog = defineCatalog({
  images: {
    faces: {
      url: '/arcade/faces.webp',
      bytes: 64,
      w: 30,
      h: 20,
      frames: { grin: { x: 0, y: 0, w: 10, h: 10 } },
    },
    pony: { url: '/art/pony.webp', bytes: 32, w: 16, h: 8 },
    ...CROWD,
  },
  sounds: {
    farm: {
      url: '/audio/farm.mp3',
      bytes: 48,
      samples: 1_323_000,
      rate: 44_100,
      channels: 2,
      delaySamples: 1105,
      paddingSamples: 695,
    },
  },
  fonts: {
    bold: {
      url: '/fonts/bold.woff2',
      bytes: 16,
      family: 'Nunito',
      weight: '700',
    },
  },
  groups: {
    boot: ['bold', 'faces'],
    farm: ['faces', 'pony', 'farm'],
    crowd: Object.keys(CROWD),
  },
  sizes: { boot: NO_SIZE, farm: NO_SIZE, crowd: NO_SIZE },
});

/** The sound's bytes as the fake serves them. */
export const FARM_BYTES = new Uint8Array(48).fill(7);

/** Bytes held once the farm group is loaded: encoded bytes, then 4 per pixel of each bitmap. */
export const FARM_CPU_BYTES = 64 + 32 + 48 + 4 * 30 * 20 + 4 * 16 * 8;

/** A FakeMedia that serves every catalog entry with bytes of its catalog size. */
export function servedMedia(): FakeMedia {
  const media = new FakeMedia()
    .route('/arcade/faces.webp', fakePicture(30, 20, 64))
    .route('/art/pony.webp', fakePicture(16, 8, 32))
    .route('/audio/farm.mp3', FARM_BYTES)
    .route('/fonts/bold.woff2', fakeFont(16));
  for (let index = 0; index < 10; index += 1)
    media.route(`/arcade/fan-${index}.webp`, fakePicture(4, 4));
  return media;
}

/** A loader of the catalog over `media`. */
export function loaderOver(media: FakeMedia) {
  return new AssetLoader(catalog, media);
}

/** A signal nobody aborts. */
export function live(): AbortSignal {
  return new AbortController().signal;
}

/** Lets every pending promise callback run (setImmediate stays real under mocked setTimeout). */
export function settle(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}
