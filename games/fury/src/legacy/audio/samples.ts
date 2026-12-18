import { loadStep, mediaBytes } from '../assets/load-step';
import type { AudioId } from '../../audio/ids';
import { decodeSample } from './graph';

/** Playback can fall back to a note. The loader offers a retry instead.
 * Keep native decoding inside the timeout, including old callback-only WebKit.
 */
export async function soundFile(
  context: AudioContext,
  id: AudioId,
  owner: AbortSignal,
) {
  try {
    const buffer = await loadStep(
      'Sound',
      async (signal) => {
        const data = await mediaBytes(
          `/audio/${id}.mp3`,
          signal,
          'Audio unavailable',
        );
        if (signal.aborted)
          throw new DOMException('Audio cancelled', 'AbortError');
        return decodeSample(context, data);
      },
      owner,
    );
    return { buffer };
  } catch (error) {
    return { error };
  }
}
