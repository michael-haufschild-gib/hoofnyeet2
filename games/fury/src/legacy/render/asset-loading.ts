import { getResolutionOfUrl, ImageSource, Texture } from 'pixi.js';
import { courseMediaPath, decodedImage, loadStep } from '../assets/load-step';

interface SharedPicture {
  owners: Set<ArenaArtwork>;
  pending: Promise<Texture>;
  cancel: AbortController;
  texture?: Texture;
}

const pictures = new Map<string, SharedPicture>();

/** The live stage and a simultaneous clip export can share decoded pixels.
 * Dispose the source only after both contexts have stopped using it.
 */
export class ArenaArtwork {
  private readonly held = new Set<string>();
  private readonly work = new AbortController();

  get signal() {
    return this.work.signal;
  }

  /** Every renderer has at most one claim on each picture. */
  load(path: string): Promise<Texture> {
    if (this.signal.aborted)
      return Promise.reject(new DOMException('Arena closed', 'AbortError'));
    const shared = pictures.get(path) ?? startPicture(path);
    shared.owners.add(this);
    this.held.add(path);
    return shared.pending;
  }

  /** Abort only the last reader's download and drop both CPU and GPU data. */
  dispose() {
    this.work.abort();
    for (const path of this.held) {
      const shared = pictures.get(path);
      if (!shared || !shared.owners.delete(this) || shared.owners.size)
        continue;
      pictures.delete(path);
      shared.cancel.abort();
      shared.texture?.destroy(true);
    }
    this.held.clear();
  }
}

type Pixels = ImageBitmap | HTMLImageElement;

function releasePixels(pixels: Pixels) {
  if ('close' in pixels) pixels.close();
  else pixels.removeAttribute('src');
}

// Keep Pixi's default bitmap colour conversion and premultiplication.
// Own the request because the worker loader cannot abort a stalled fetch,
// and attempting to unload it waits on the very same pending promise.
async function readPixels(path: string, signal: AbortSignal): Promise<Pixels> {
  if (typeof createImageBitmap !== 'function')
    return decodedImage(path, signal, true);
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error('Illustration unavailable. Try again.');
  const blob = await response.blob();
  if (signal.aborted) throw new DOMException('Image cancelled', 'AbortError');
  const pixels = await createImageBitmap(blob);
  if (!signal.aborted) return pixels;
  pixels.close();
  throw new DOMException('Image cancelled', 'AbortError');
}

function pictureTexture(path: string, pixels: Pixels) {
  const label = new URL(path, document.baseURI).href;
  const source = new ImageSource({
    label,
    resource: pixels,
    resolution: getResolutionOfUrl(path),
    alphaMode: 'premultiply-alpha-on-upload',
  });
  // Unload can mean temporary GPU eviction or context loss. Keep the CPU
  // copy available until destruction, when restoration is no longer possible.
  source.once('destroy', () => releasePixels(pixels));
  return new Texture({ source, label });
}

function startPicture(path: string) {
  const cancel = new AbortController();
  const shared: SharedPicture = {
    owners: new Set(),
    cancel,
    pending: loadStep(
      'Illustration',
      (signal) => readPixels(courseMediaPath(path), signal),
      cancel.signal,
    )
      .then((pixels) => {
        if (cancel.signal.aborted) {
          releasePixels(pixels);
          throw new DOMException('Arena closed', 'AbortError');
        }
        try {
          shared.texture = pictureTexture(path, pixels);
          return shared.texture;
        } catch (error) {
          releasePixels(pixels);
          throw error;
        }
      })
      .catch((error) => {
        if (pictures.get(path) === shared) pictures.delete(path);
        throw error;
      }),
  };
  pictures.set(path, shared);
  return shared;
}
