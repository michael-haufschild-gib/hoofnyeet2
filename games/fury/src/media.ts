import {
  defineCatalog,
  type MediaPath,
} from '../../../packages/assets/src/index';

/** Fury shares one file loader for versioned pictures and recordings. Host groups stay empty. */
export const FURY_CATALOG = defineCatalog({
  images: {},
  sounds: {},
  fonts: {},
  groups: {},
  sizes: {},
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
