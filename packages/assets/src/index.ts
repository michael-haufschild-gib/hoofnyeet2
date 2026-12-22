/**
 * @kiln/assets: the asset catalog, the loader (the only code that fetches
 * media) and mediaUrl. Layer 1 over @kiln/core; it runs in the page and
 * never touches pixi.js or Web Audio.
 *
 * - Catalog: defineCatalog reads a game's src/assets.gen.json, which
 *   tooling/assets/catalog.mjs writes from its assets.json: every picture
 *   (ImageEntry, with frames), sound (AudioEntry, with the LAME delay and
 *   padding) and font (FontEntry) by id, the load groups, and each group's
 *   bytes per budget line (GroupSize).
 * - AssetLoader: loads groups for owners under LOAD_POLICY (6 requests at
 *   once, 15 s per attempt, 2 retries), shares each request between the
 *   loads that want it, resolves a LoadReport and never rejects, and frees
 *   an entry when its last owner releases it. It keeps encoded bytes so
 *   pictures can be decoded again after a lost context; decodableCopy hands
 *   decodeAudioData bytes it may detach. loadFile loads a picture or a sound
 *   no catalog lists by its public path (MediaPath) the same way. Set
 *   LoadOptions.images to 'encoded' to reserve picture bytes. A later
 *   ordinary load decodes those bytes under the same queue and deadline.
 *   Set it to 'open' when another renderer closed an uploaded bitmap and
 *   a new texture needs its pixels again. A loose file can ask for a crop
 *   of the original picture when first decoded. AssetLoader.crop reports
 *   the rectangle all its owners share through upload and recovery.
 *   LoadOptions.priority orders waiting work by its most urgent live
 *   owner. Active work keeps its slot and retries rejoin the queue.
 * - MediaPort: the page under the loader (fetch, picture decode, font
 *   faces); webMedia(beforeBitmap?, lifecycle?) is the page's own. Only
 *   pass a lifecycle for a player that must stop loading when hidden.
 *   AssetLoader then parks requests and restore decodes, aborts transfers
 *   and reopens the interrupted attempt on visibility without spending a
 *   retry. Complete bodies stay available. Release also cancels parked work.
 * - refreshModulePreloads: recover missing build files relative to the
 *   document directory on manual reload.
 * - mediaUrl: a public path at this build's version (`?v=` and 12 hex
 *   digits of the file's SHA-256), unchanged outside a build.
 */

export {
  type AudioEntry,
  type Catalog,
  type CatalogData,
  type CatalogEntry,
  defineCatalog,
  type FontEntry,
  type Frame,
  type GroupSize,
  type ImageEntry,
  type StoredEntry,
} from './catalog.ts';
export { decodableCopy } from './copy.ts';
export {
  type FailReason,
  type LoadPriority,
  LOAD_POLICY,
} from './fetch-entry.ts';
export { AssetLoader, type MediaPath } from './loader.ts';
export type {
  LoadFailure,
  LoadOptions,
  LoadOutcome,
  LoadReport,
} from './load-report.ts';
export { type MediaPort, webMedia } from './media.ts';
export { mediaUrl } from './media-url.ts';
export { refreshModulePreloads } from './preloads.ts';
