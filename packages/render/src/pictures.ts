/**
 * The stable texture of every catalog picture, and its upload: one Texture
 * per id for the host's life, its source swapped in when the picture is
 * resident and back to the placeholder when it is evicted. Keeps the CPU
 * copy Pixi re-uploads from after a lost context. Also the texture of a
 * picture no catalog holds.
 */

import type { AssetLoader, Catalog } from '@kiln/assets';
import { ImageSource, Rectangle, Texture, type WebGLRenderer } from 'pixi.js';

/**
 * The CPU copy kept for restoring a lost context: 'bitmap' (desktop) keeps
 * each ImageBitmap for its texture's life; 'encoded' (phones) closes it
 * after upload, keeps the loader's encoded bytes and decodes them again to
 * restore.
 */
export type CpuCopy = 'bitmap' | 'encoded';

/**
 * A texture showing `bitmap`, a decoded picture the host's catalog does not
 * hold (one @kiln/assets#AssetLoader loadFile loaded), labelled `label`.
 * The bitmap is its CPU copy: Pixi uploads it again on the first draw after
 * a lost context, and after its collector frees the GPU copy of a picture
 * left undrawn, so keep the bitmap open until the texture is destroyed.
 * destroy(true) frees the GPU copy and leaves the bitmap to its loader.
 */
export function bitmapTexture(bitmap: ImageBitmap, label: string): Texture {
  return new Texture({
    source: new ImageSource({ resource: bitmap, label }),
    label,
  });
}

/** Where pictures come from: an @kiln/assets#AssetLoader that loaded their groups. */
export type PictureSource<Id extends string, G extends string> = Pick<
  AssetLoader<Id, G>,
  'bitmap' | 'redecode'
>;

/** One picture and the source it shows, null while not resident. */
interface Picture {
  readonly texture: Texture;
  /** 4 bytes a pixel, as the GPU holds it. */
  readonly gpuBytes: number;
  /** What its CPU copy holds: the bitmap, or the encoded file. */
  readonly copyBytes: number;
  source: ImageSource | null;
}

/** Every picture of a catalog, by id. */
export class PictureBank<Id extends string, G extends string> {
  private readonly catalog: Catalog<Id, G>;
  private readonly art: PictureSource<Id, G>;
  private readonly copy: CpuCopy;
  private readonly pictures = new Map<Id, Picture>();

  constructor(
    catalog: Catalog<Id, G>,
    art: PictureSource<Id, G>,
    copy: CpuCopy,
  ) {
    this.catalog = catalog;
    this.art = art;
    this.copy = copy;
  }

  /** The stable texture of picture `id`; throws an [AGENT FIX] Error for an id that is no picture. */
  texture(id: Id): Texture {
    return this.picture(id).texture;
  }

  /** The pictures of `group`, in catalog order. */
  ids(group: G): Id[] {
    return this.catalog.groups[group].filter(
      (id) => this.catalog.entries[id].kind === 'image',
    );
  }

  /** True once picture `id` shows its own pixels. */
  resident(id: Id): boolean {
    return this.picture(id).source !== null;
  }

  /** GPU bytes of picture `id`. */
  gpuBytes(id: Id): number {
    return this.picture(id).gpuBytes;
  }

  /** Bytes held on the budget's 'gpu' and 'imageCopies' lines by these pictures. */
  bytes(ids: readonly Id[]): { gpu: number; imageCopies: number } {
    let gpu = 0;
    let imageCopies = 0;
    for (const id of ids) {
      const picture = this.picture(id);
      gpu += picture.gpuBytes;
      imageCopies += picture.copyBytes;
    }
    return { gpu, imageCopies };
  }

  /** The decoded picture: the loader's bitmap, or its kept bytes decoded again. */
  async decode(id: Id): Promise<ImageBitmap> {
    return this.art.bitmap(id) ?? (await this.art.redecode(id));
  }

  /**
   * Uploads `bitmap` as picture `id` on `renderer` and shows it; in
   * 'encoded' mode the bitmap is closed after. Does nothing for a resident
   * picture.
   */
  upload(id: Id, bitmap: ImageBitmap, renderer: WebGLRenderer): void {
    const picture = this.picture(id);
    if (picture.source !== null) return;
    const source = new ImageSource({ resource: bitmap, label: id });
    source.autoGarbageCollect = false;
    renderer.texture.initSource(source);
    if (this.copy === 'encoded') bitmap.close();
    picture.source = source;
    picture.texture.source = source;
    picture.texture.update();
  }

  /** Shows the placeholder for picture `id` again and frees its GPU texture; the copy stays the loader's. */
  unload(id: Id): void {
    const picture = this.picture(id);
    const { source } = picture;
    if (source === null) return;
    picture.source = null;
    picture.texture.source = Texture.EMPTY.source;
    picture.texture.update();
    source.destroy();
  }

  /**
   * Uploads every resident picture again on `renderer` (after a restore or
   * onto a new renderer). In 'encoded' mode each is decoded again from the
   * loader's bytes, swapped in, uploaded and closed, one at a time, so a
   * phone never holds more than one decoded copy. Stops once `alive` turns
   * false, leaving the bitmap it got open: the loader shares one decode
   * between callers, so it may be the one the live restore uploads.
   */
  async restore(renderer: WebGLRenderer, alive: () => boolean): Promise<void> {
    for (const [id, picture] of this.pictures) {
      if (!alive()) return;
      const { source } = picture;
      if (source === null) continue;
      if (this.copy === 'bitmap') renderer.texture.initSource(source);
      else await this.redecode(id, picture, source, renderer, alive);
    }
  }

  /** Swaps a fresh decode of picture `id` into `source`, uploads it and closes it. */
  private async redecode(
    id: Id,
    picture: Picture,
    source: ImageSource,
    renderer: WebGLRenderer,
    alive: () => boolean,
  ): Promise<void> {
    const bitmap = await this.art.redecode(id);
    if (!alive()) return;
    if (picture.source === source) {
      source.resource = bitmap;
      renderer.texture.initSource(source);
    }
    bitmap.close();
  }

  /** Unloads every picture and destroys the stable textures. */
  dispose(): void {
    for (const [id, picture] of this.pictures) {
      this.unload(id);
      picture.texture.destroy(false);
    }
    this.pictures.clear();
  }

  private picture(id: Id): Picture {
    const known = this.pictures.get(id);
    if (known !== undefined) return known;
    const entry = this.catalog.entries[id];
    if (entry.kind !== 'image')
      throw new Error(
        `[AGENT FIX]: ${id} is not a picture but a catalog ${entry.kind} entry; only pictures have textures.`,
      );
    const gpuBytes = entry.w * entry.h * 4;
    const picture: Picture = {
      texture: new Texture({
        source: Texture.EMPTY.source,
        frame: new Rectangle(0, 0, entry.w, entry.h),
        label: id,
        dynamic: true,
      }),
      gpuBytes,
      copyBytes: this.copy === 'bitmap' ? gpuBytes : entry.bytes,
      source: null,
    };
    this.pictures.set(id, picture);
    return picture;
  }
}
