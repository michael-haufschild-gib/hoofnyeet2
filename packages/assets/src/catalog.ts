/**
 * The catalog: every media file a game loads, as tooling/assets/catalog.mjs
 * measured it, and the groups the loader loads them in.
 */

import type { BudgetLine } from '@kiln/core';

/** A rectangle of a picture in px from its top-left corner: one sprite of a sheet. */
export interface Frame {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A picture (PNG, WebP or AVIF). */
export interface ImageEntry {
  readonly kind: 'image';
  /** The public path, such as `/arcade/faces.webp`; the loader requests mediaUrl(url). */
  readonly url: string;
  /** Encoded size of the file. */
  readonly bytes: number;
  /** Width in px. */
  readonly w: number;
  /** Height in px. */
  readonly h: number;
  /** Named sprites of a sheet, each inside the picture. */
  readonly frames?: Readonly<Record<string, Frame>>;
}

/**
 * An MP3. A decoder that ignores its LAME tag returns delaySamples +
 * samples + paddingSamples samples per channel; one that honours the tag
 * returns samples alone.
 */
export interface AudioEntry {
  readonly kind: 'audio';
  /** The public path, such as `/audio/farm.mp3`. */
  readonly url: string;
  /** Encoded size of the file. */
  readonly bytes: number;
  /** Length of the music in samples per channel: what the encoder was given. */
  readonly samples: number;
  /** Samples per second. */
  readonly rate: number;
  /** 1 (mono) or 2. */
  readonly channels: number;
  /** Samples a tag-blind decoder puts before the music: the encoder delay plus the decoder's 529. 0 without a LAME tag. */
  readonly delaySamples: number;
  /** Samples a tag-blind decoder puts after the music: the encoder padding less the decoder's 529. 0 without a LAME tag. */
  readonly paddingSamples: number;
}

/** A WOFF2 font face. */
export interface FontEntry {
  readonly kind: 'font';
  /** The public path, such as `/fonts/nunito-bold.woff2`. */
  readonly url: string;
  /** Encoded size of the file. */
  readonly bytes: number;
  /** The CSS font-family the face is registered under. */
  readonly family: string;
  /** The CSS font-weight it serves, such as '700'. */
  readonly weight: string;
}

/** One media file of the catalog. */
export type CatalogEntry = ImageEntry | AudioEntry | FontEntry;

/**
 * Bytes a group holds on each line of @kiln/core#createBudget once loaded,
 * as a phone holds them: gpu 4 per pixel, imageCopies the encoded pictures,
 * audio 4 per sample and channel of the tag-blind length at each file's own
 * rate, encodedAudio the encoded sounds. A desktop render host keeps
 * ImageBitmaps as its copies, so its imageCopies equal gpu; an AudioContext
 * resamples to its own rate, so the audio engine scales each sound by
 * contextRate / rate.
 */
export type GroupSize = Readonly<Record<BudgetLine, number>>;

/** Every entry by id (ids are unique across kinds), and the ids each load group holds. */
export interface Catalog<
  Id extends string = string,
  Group extends string = string,
> {
  readonly entries: Readonly<Record<Id, CatalogEntry>>;
  readonly groups: Readonly<Record<Group, readonly Id[]>>;
  readonly sizes: Readonly<Record<Group, GroupSize>>;
}

/** An entry as assets.gen.json stores it: in the section of its kind, without `kind`. */
export type StoredEntry<E extends CatalogEntry> = Omit<E, 'kind'>;

/** The shape of a game's src/assets.gen.json, as tooling/assets/catalog.mjs writes it. */
export interface CatalogData<
  I extends string,
  S extends string,
  F extends string,
  G extends string,
> {
  readonly images: Readonly<Record<I, StoredEntry<ImageEntry>>>;
  readonly sounds: Readonly<Record<S, StoredEntry<AudioEntry>>>;
  readonly fonts: Readonly<Record<F, StoredEntry<FontEntry>>>;
  readonly groups: Readonly<Record<G, readonly string[]>>;
  readonly sizes: Readonly<Record<G, GroupSize>>;
}

/** The [AGENT FIX] for an assets.gen.json its generator could not have written. */
function edited(problem: string): Error {
  return new Error(
    `[AGENT FIX]: assets.gen.json ${problem}, so it was edited by hand. Edit the game's assets.json and rerun tooling/assets/catalog.mjs instead.`,
  );
}

/** Puts every entry of one section into `into` with its kind, refusing an id seen before. */
function addSection<E extends CatalogEntry>(
  into: Record<string, CatalogEntry>,
  stored: Readonly<Record<string, StoredEntry<E>>>,
  withKind: (entry: StoredEntry<E>) => E,
): void {
  for (const [id, entry] of Object.entries(stored)) {
    if (Object.hasOwn(into, id)) throw edited(`lists ${id} twice`);
    into[id] = withKind(entry);
  }
}

/**
 * The catalog of a game's src/assets.gen.json, its sections merged into one
 * map of entries by id. Throws an [AGENT FIX] Error when an id is in two
 * sections or a group names an id no section has.
 */
export function defineCatalog<
  I extends string,
  S extends string,
  F extends string,
  G extends string,
>(data: CatalogData<I, S, F, G>): Catalog<I | S | F, G> {
  const entries: Record<string, CatalogEntry> = {};
  addSection<ImageEntry>(entries, data.images, (e) => ({
    ...e,
    kind: 'image',
  }));
  addSection<AudioEntry>(entries, data.sounds, (e) => ({
    ...e,
    kind: 'audio',
  }));
  addSection<FontEntry>(entries, data.fonts, (e) => ({ ...e, kind: 'font' }));
  const groups: Record<string, readonly (I | S | F)[]> = {};
  const isEntry = (key: string): key is I | S | F =>
    Object.hasOwn(entries, key);
  for (const [group, ids] of Object.entries<readonly string[]>(data.groups)) {
    const unknown = ids.find((key) => !isEntry(key));
    if (unknown !== undefined)
      throw edited(`puts ${unknown}, which has no entry, in group ${group}`);
    groups[group] = Object.freeze(ids.filter(isEntry));
  }
  return Object.freeze({
    entries: Object.freeze(entries),
    groups: Object.freeze(groups),
    sizes: data.sizes,
  });
}
