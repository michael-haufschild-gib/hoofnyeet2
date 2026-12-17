/** Bytes for an API that takes its input away. */

/**
 * A fresh ArrayBuffer holding exactly `bytes`. Hand it to decodeAudioData,
 * which detaches the buffer it is given: the loader's own bytes stay intact,
 * so the sound can be decoded again after the audio context is lost.
 */
export function decodableCopy(bytes: Uint8Array<ArrayBuffer>): ArrayBuffer {
  return bytes.slice().buffer;
}
