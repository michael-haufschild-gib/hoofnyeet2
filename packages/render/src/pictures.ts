/**
 * The stable texture of every catalog picture, and its upload: one Texture
 * per id for the host's life, its source swapped in when the picture is
 * resident and back to the placeholder when it is evicted. Keeps the CPU
 * copy Pixi re-uploads from after a lost context. Also the texture of a
 * picture no catalog holds.
 */

import type { AssetLoader, Catalog, MediaPath } from '@kiln/assets';
import type { MemoryBudget } from '@kiln/core';
import {
  extensions,
  ExtensionType,
  type GLTextureUploader,
  glUploadImageResource,
  ImageSource,
  Rectangle,
  Texture,
  type WebGLRenderer,
} from 'pixi.js';
import * as meter from './meter.ts';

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
 * By default keep its bitmap open for Pixi to upload after collection or
 * a lost context. RenderHost.trackPicture can hand the host responsibility
 * for that copy on phones. destroy(true) ends the texture's lifetime and
 * releases the GPU copy. Its loader still owns the file.
 */
export function bitmapTexture(bitmap: ImageBitmap, label: string): Texture {
  const source = new FileImage({ resource: bitmap, label });
  return new Texture({ source, label });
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

/** A loose file's first bind can be a draw or a background upload. */
class FileImage extends ImageSource {
  uploaded: (() => void) | null = null;
  residentBytes = 0;
}

const FIRST_UPLOAD: GLTextureUploader = {
  id: 'kiln-file',
  upload(source, gpu, gl, version, target, allocate) {
    glUploadImageResource.upload(source, gpu, gl, version, target, allocate);
    if (source instanceof FileImage) source.uploaded?.();
  },
};

// Pixi reads the named uploaders when each renderer is made. Observing
// first bind here avoids scanning every sprite sheet after every frame.
extensions.add({
  type: ExtensionType.TextureUploaderWebGL,
  name: FIRST_UPLOAD.id,
  ref: FIRST_UPLOAD,
});

type Files = Pick<AssetLoader, 'bitmap' | 'encoded' | 'redecode'>;

type Opening = 'opening' | 'crossfade' | 'standby';

interface LoosePicture {
  readonly url: MediaPath;
  readonly files: Files;
  readonly texture: Texture;
  readonly source: FileImage;
  readonly pixels: number;
  readonly encoded: number;
  pending?: Opening;
}

const FILES = 'render:files';
// A full four MiB transfer on the next frame after a draw can miss a
// phone's refresh. Give first binds their own frame and stage a MiB at
// a time on spare ones. A larger source must travel alone.
const FILE_BATCH = 1024 * 1024;

/** Every picture of a catalog, by id, and metered loose files. */
export class PictureBank<Id extends string, G extends string> {
  private readonly catalog: Catalog<Id, G>;
  private readonly art: PictureSource<Id, G>;
  private readonly copy: CpuCopy;
  private readonly pictures = new Map<Id, Picture>();
  private readonly budget: MemoryBudget;
  private readonly loose = new Map<FileImage, LoosePicture>();
  private readonly bitmaps = new Map<FileImage, Texture>();
  private interrupted: Id | LoosePicture | undefined;
  private copies = 0;
  private gpu = 0;
  private sent = 0;

  constructor(
    catalog: Catalog<Id, G>,
    art: PictureSource<Id, G>,
    copy: CpuCopy,
    budget: MemoryBudget,
  ) {
    this.budget = budget;
    this.catalog = catalog;
    this.art = art;
    this.copy = copy;
  }

  /** Track until destruction. A repeat offer reports whether this picture is still on the GPU. */
  readonly trackPicture = (texture: Texture, url: MediaPath, files: Files) => {
    const source = texture.source;
    const bitmap = files.bitmap(url);
    const bytes = files.encoded(url);
    if (
      !(source instanceof FileImage) ||
      !bitmap ||
      source.resource !== bitmap ||
      !bytes
    )
      throw new Error(
        `[AGENT FIX]: trackPicture needs the bitmapTexture of the loaded file ${url} before its first draw.`,
      );
    if (this.loose.has(source) || this.bitmaps.has(source))
      return source.residentBytes > 0;
    const pixels = bitmap.width * bitmap.height * 4;
    this.copies += pixels;
    source.uploadMethodId = FIRST_UPLOAD.id;
    if (this.copy === 'bitmap') return this.watch(texture, source, pixels);
    const encoded = bytes.byteLength;
    const file = { url, files, texture, source, pixels, encoded };
    this.loose.set(source, file);
    this.copies += encoded;
    this.meter();
    source.once('destroy', () => this.drop(file));
    source.uploaded = () => {
      source.uploadMethodId = glUploadImageResource.id;
      source.uploaded = null;
      source.autoGarbageCollect = false;
      bitmap.close();
      this.sent += pixels;
      this.copies -= pixels;
      this.charge(source);
    };
  };

  private charge(source: FileImage) {
    if (source.residentBytes) return;
    source.residentBytes = meter.pictureGpuBytes(source);
    this.gpu += source.residentBytes;
    this.meter();
  }

  /** Desktop keeps the bitmap open. Pixi can collect and bind its texture repeatedly. */
  private watch(texture: Texture, source: FileImage, pixels: number) {
    this.bitmaps.set(source, texture);
    this.meter();
    source.uploaded = () => this.charge(source);
    source.on('unload', () => {
      if (!source.residentBytes) return;
      this.gpu -= source.residentBytes;
      source.residentBytes = 0;
      this.meter();
    });
    source.once('destroy', () => {
      source.uploaded = null;
      this.bitmaps.delete(source);
      this.copies -= pixels;
      this.meter();
    });
  }

  /** Use spare frame bytes to release excess phone copies once first binds have settled. */
  trim(renderer: WebGLRenderer, allowance: number) {
    if (this.sent === 0 && allowance > 0 && this.over())
      this.advance(renderer, allowance, Math.min(FILE_BATCH, allowance));
    this.sent = 0;
  }

  /** A crossfade briefly needs both stages. Keep one backdrop's worth of room for new targets. */
  stageBackdrop(renderer: WebGLRenderer, texture: Texture, limit: number) {
    if (this.sent !== 0 || texture.destroyed) return;
    const source = texture.source;
    if (!(source instanceof FileImage) || !source.uploaded) return;
    const file = this.loose.get(source);
    if (!file || file.pixels > limit) return;
    if (!meter.backdropFits(this.budget, renderer, source, limit)) return;
    if (!renderer.gl.isContextLost()) renderer.texture.initSource(source);
  }

  /** An immediate restart fits a permanent quality floor. Finish pending work under its loader first. */
  warm(renderer: WebGLRenderer) {
    // Let the complete cast take priority regardless of which download
    // finished first. Leave room for targets the new scene has yet to build.
    for (const file of this.loose.values())
      if (file.pending === 'standby')
        this.prime(file.texture, renderer, 'standby');
    if (this.over()) this.advance(renderer, meter.UPLOAD_POLICY.frameBytes);
    this.sent = 0;
  }

  private over() {
    if (this.copy === 'bitmap' || this.copies === 0) return false;
    // Without catalog pictures our bill is the whole line. Avoid walking
    // the ledger every frame once the phone is back under budget.
    const used =
      this.pictures.size === 0 ? this.copies : this.budget.used('imageCopies');
    return used > this.budget.caps.imageCopies;
  }

  private advance(renderer: WebGLRenderer, maxFile: number, batch?: number) {
    let left = meter.pictureRoom(this.budget, batch !== undefined);
    batch ??= left;
    for (const { source, pixels } of this.loose.values()) {
      const gpu = source.uploaded && meter.pictureGpuBytes(source);
      if (!gpu || pixels > maxFile || gpu > left) continue;
      if (renderer.gl.isContextLost()) return;
      renderer.texture.initSource(source);
      left = Math.min(left - gpu, batch - pixels);
      if (left <= 0 || !this.over()) return;
    }
  }

  private drop(file: LoosePicture) {
    if (this.interrupted === file) this.interrupted = undefined;
    const { source, pixels, encoded } = file;
    this.loose.delete(source);
    if (source.uploaded === null) this.gpu -= source.residentBytes;
    else {
      source.uploaded = null;
      this.copies -= pixels;
    }
    this.copies -= encoded;
    this.meter();
  }

  private meter() {
    if (this.loose.size || this.bitmaps.size) {
      this.budget.hold(FILES, 'gpu', this.gpu);
      this.budget.hold(FILES, 'imageCopies', this.copies);
    } else this.budget.release(FILES);
  }

  /** Under the loader, close each phone decode before later files can pile up. */
  prime(
    texture: Texture,
    renderer: WebGLRenderer | null,
    mode: Opening,
    retired = 0,
  ) {
    const source = texture.source;
    if (!(source instanceof FileImage) || !source.uploaded) return;
    const file = this.loose.get(source);
    if (!file) return;
    if (!renderer) {
      file.pending = mode;
      return;
    }
    file.pending = undefined;
    const { budget, gpu } = this;
    const bill = meter.openingBill(budget, gpu, mode, retired, renderer);
    if (bill + meter.pictureGpuBytes(source) <= budget.caps.gpu)
      renderer.texture.initSource(source);
  }

  /** A preview or a decode already in flight can arrive even while owners restore. */
  resumeOpenings(renderer: WebGLRenderer): void {
    for (const file of this.loose.values()) {
      if (!file.pending || file.pending === 'standby') continue;
      if (renderer.gl.isContextLost()) return;
      this.prime(file.texture, renderer, file.pending);
    }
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
    if (this.interrupted === id) this.interrupted = undefined;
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
    if (this.copy === 'bitmap') return this.restoreBitmaps(renderer, alive);
    for (const id of this.restoreOrder()) {
      if (!alive()) return;
      await this.redecode(id, renderer, alive);
    }
  }

  private restoreBitmaps(renderer: WebGLRenderer, alive: () => boolean) {
    // A reset frees GPU textures without an unload on each source.
    for (const source of this.bitmaps.keys()) source.residentBytes = 0;
    this.gpu = 0;
    this.meter();
    for (const { source } of this.pictures.values())
      if (source && alive()) renderer.texture.initSource(source);
  }

  // A decode shared with a stale restore may still be pending or already open.
  // Use it first so two entire venue paintings never overlap on a phone.
  private *restoreOrder() {
    const first = this.interrupted;
    if (first !== undefined) yield first;
    for (const [id, p] of this.pictures) if (id !== first && p.source) yield id;
    for (const file of this.loose.values())
      if (file !== first && !file.source.uploaded) yield file;
  }

  private async redecode(
    id: Id | LoosePicture,
    renderer: WebGLRenderer,
    alive: () => boolean,
  ): Promise<void> {
    const source = typeof id === 'string' ? this.picture(id).source : id.source;
    if (!source) return;
    this.interrupted = id;
    let bitmap: ImageBitmap | undefined;
    try {
      const decoded = await (typeof id === 'string'
        ? this.art.redecode(id)
        : id.files.redecode(id.url));
      if (!alive()) return;
      bitmap = decoded;
      this.interrupted = undefined;
      if (source.destroyed) return;
      source.resource = bitmap;
      renderer.texture.initSource(source);
    } catch (error) {
      // A departing run can cancel a decode. An upload failure always counts.
      if (bitmap || !source.destroyed) throw error;
    } finally {
      if (bitmap) bitmap.close();
    }
  }

  /** Unloads every picture and destroys the stable textures. */
  dispose(): void {
    for (const [id, picture] of this.pictures) {
      this.unload(id);
      picture.texture.destroy(false);
    }
    this.pictures.clear();
    for (const { texture } of this.loose.values()) texture.destroy(true);
    for (const texture of this.bitmaps.values()) texture.destroy(true);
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
