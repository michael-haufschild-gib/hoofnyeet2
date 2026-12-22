import {
  mediaUrl,
  type Catalog,
  type CatalogEntry,
  type MediaPath,
} from '../../../packages/assets/src/index';
import { catalog, type GroupId } from './assets.gen';

/** True for a public path, which is how Fury names every picture and sound. */
export function isMediaPath(path: string): path is MediaPath {
  return path.startsWith('/');
}

/** DOM art and the loader share the same revision key, including on failed font retries. */
export function furyMediaPath(path: MediaPath): MediaPath {
  const url = mediaUrl(path);
  return isMediaPath(url) ? url : path;
}

/** Validate a loose art path before resolving the same revision as the DOM. */
export function pictureUrl(path: string) {
  if (!isMediaPath(path))
    throw new Error(
      `[AGENT FIX]: FuryArt.load(${path}) needs a public path from /, as /art/sprites/hay.webp.`,
    );
  return furyMediaPath(path);
}

// Match the weight ranges registered in the shell even on a partially offline launch.
const RANGES = new Map([
  ['400', '400 500'],
  ['700', '600 800'],
  ['900', '900 1000'],
]);

// Preview, textures, audio and context restores claim individual files by their
// versioned path. Group reservations must own exactly those same loader slots.
function openingCatalog(): Catalog<string, GroupId> {
  const entries: Record<string, CatalogEntry> = {};
  function paths(group: GroupId) {
    return catalog.groups[group].map((id) => {
      const entry = catalog.entries[id];
      if (entry.kind === 'font') {
        entries[id] = {
          ...entry,
          weight: RANGES.get(entry.weight) ?? entry.weight,
        };
        return id;
      }
      const url = mediaUrl(entry.url);
      entries[url] = { ...entry, url };
      return url;
    });
  }
  const groups = {
    pony: paths('pony'),
    title: paths('title'),
    contact: paths('contact'),
    '400': paths('400'),
    '700': paths('700'),
    '900': paths('900'),
  };
  return { entries, groups, sizes: catalog.sizes };
}

/** Measured files common to every opening. Other pages still belong to their selected stop. */
export const FURY_CATALOG = openingCatalog();
