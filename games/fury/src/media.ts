import {
  defineCatalog,
  type MediaPath,
} from '../../../packages/assets/src/index';

const REGISTERED = { gpu: 0, imageCopies: 0, audio: 0, encodedAudio: 0 };

/** CSS normally loads Nunito. Only a failed face needs a group to register fresh bytes. */
export const FURY_CATALOG = defineCatalog({
  images: {},
  sounds: {},
  fonts: {
    regular: {
      url: furyMediaPath('/fonts/nunito-regular.woff2'),
      family: 'Nunito',
      weight: '400 500',
      bytes: 48_444,
    },
    semibold: {
      url: furyMediaPath('/fonts/nunito-semibold.woff2'),
      family: 'Nunito',
      weight: '600 800',
      bytes: 47_932,
    },
    bold: {
      url: furyMediaPath('/fonts/nunito-bold.woff2'),
      family: 'Nunito',
      weight: '900 1000',
      bytes: 48_796,
    },
  },
  groups: { '400': ['regular'], '700': ['semibold'], '900': ['bold'] },
  sizes: { '400': REGISTERED, '700': REGISTERED, '900': REGISTERED },
});

/** True for a public path, which is how Fury names every picture and sound. */
export function isMediaPath(path: string): path is MediaPath {
  return path.startsWith('/');
}

declare const __HOOF_COURSE_MEDIA__: Readonly<Record<string, string>>;

/**
 * `path` at this build's version. The build injects its version table as
 * __HOOF_COURSE_MEDIA__ (tooling/vite/media-version.ts), which the loader's
 * own versioning (@kiln/assets#mediaUrl) does not read; under the dev
 * server and in node nothing is injected and the path stays as it is.
 */
export function furyMediaPath(path: MediaPath): MediaPath {
  if (typeof __HOOF_COURSE_MEDIA__ === 'undefined') return path;
  const versioned = __HOOF_COURSE_MEDIA__[path];
  return versioned !== undefined && isMediaPath(versioned) ? versioned : path;
}
