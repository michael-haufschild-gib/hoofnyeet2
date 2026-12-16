/**
 * Seeded randomness that replays bit for bit: mulberry32 draws and FNV-1a
 * seeds. `random` and `hashSeed` reproduce Fury's original generators
 * exactly (this package's tests/fixtures/rng-vectors.json pins both), so a
 * sim moving onto them keeps its goldens.
 */

/** mulberry32's Weyl increment, added to the state before every draw. */
const WEYL = 0x6d2b79f5;

/** FNV-1a 32-bit offset basis and prime. */
const FNV_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** 2^32, which maps a uint32 draw onto [0, 1). */
const UINT32_RANGE = 4294967296;

/**
 * A random stream kept as plain data, so it can live in sim state and be
 * hashed and saved with it. `s` is the uint32 mulberry32 state; nextRandom
 * advances it.
 */
export interface Stream {
  s: number;
}

/**
 * One mulberry32 draw from `st`, in [0, 1); advances `st.s`. Drawing n
 * times from `{ s: seed >>> 0 }` yields the same n numbers as random(seed).
 */
export function nextRandom(st: Stream): number {
  const s = (st.s + WEYL) >>> 0;
  st.s = s;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
}

/**
 * A generator over `seed` (coerced to uint32) returning numbers in [0, 1).
 * Each call advances state held in the closure, so a replay recreates the
 * generator from the same seed. Sim state that must survive a save or a
 * checkpoint holds a Stream instead.
 */
export function random(seed: number): () => number {
  const st: Stream = { s: seed >>> 0 };
  return () => nextRandom(st);
}

/**
 * FNV-1a over the first UTF-16 unit of each code point of `text`, as a
 * uint32. An astral character hashes as its high surrogate alone; lone
 * surrogates hash as themselves.
 */
export function hashSeed(text: string): number {
  let h = FNV_BASIS;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), FNV_PRIME);
    if ((text.codePointAt(i) ?? 0) > 0xffff) i += 1;
  }
  return h >>> 0;
}

/**
 * A stream derived from stable keys: `s` is hashSeed of
 * `label#seed#key1#key2…` with the seed as a uint32. The same seed, label
 * and keys always give the same stream, so code derives one where it needs
 * it (a level, a wave, an offer) instead of carrying a generator across
 * boundaries. Throws a RangeError for a label holding `#` (it would collide
 * with another label's keys) or a key that is not a safe integer.
 */
export function stream(seed: number, label: string, ...keys: number[]): Stream {
  if (label.includes('#'))
    throw new RangeError(
      `[AGENT FIX]: stream label ${JSON.stringify(label)} contains '#', which separates keys; pick a label without it.`,
    );
  let text = label + '#' + (seed >>> 0);
  for (const key of keys) {
    if (!Number.isSafeInteger(key))
      throw new RangeError(
        `[AGENT FIX]: stream key ${String(key)} under ${JSON.stringify(label)} is not an integer; derive streams from integer ids (level, wave, step).`,
      );
    text += '#' + key;
  }
  return { s: hashSeed(text) };
}
