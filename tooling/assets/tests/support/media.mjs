/**
 * Media bytes built in memory for the catalog generator's tests: MP3 frames
 * with Xing, Info and LAME tags, and the headers of PNG, WebP and AVIF
 * pictures. Nothing here is written under public/.
 */

/** Bytes of `length` zeros. */
function zeros(length) {
  return new Uint8Array(length);
}

/** `parts` (byte arrays and Latin-1 strings) end to end. */
export function concat(...parts) {
  const arrays = parts.map((part) =>
    typeof part === 'string'
      ? Uint8Array.from(part, (c) => c.charCodeAt(0))
      : part,
  );
  const out = new Uint8Array(
    arrays.reduce((sum, part) => sum + part.length, 0),
  );
  let at = 0;
  for (const part of arrays) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** `value` as `size` big-endian bytes. */
export function be(value, size) {
  return Uint8Array.from(
    { length: size },
    (_, i) => (value >>> (8 * (size - 1 - i))) & 0xff,
  );
}

/** `value` as `size` little-endian bytes. */
export function le(value, size) {
  return Uint8Array.from(
    { length: size },
    (_, i) => (value >>> (8 * i)) & 0xff,
  );
}

const VERSION_BITS = { 1: 3, 2: 2, 2.5: 0 };
const RATE_INDEX = {
  44_100: 0,
  48_000: 1,
  32_000: 2,
  22_050: 0,
  24_000: 1,
  16_000: 2,
  11_025: 0,
};
const KBPS_INDEX = { 1: { 128: 9, 96: 7 }, 2: { 64: 8, 32: 4 } };

/** The 4-byte header of a layer III frame, and the frame's length and side-information size. */
function header({ mpeg, rate, channels, kbps }) {
  const table = mpeg === 1 ? KBPS_INDEX[1] : KBPS_INDEX[2];
  const word =
    (0x7ff << 21) |
    (VERSION_BITS[mpeg] << 19) |
    (1 << 17) |
    (1 << 16) |
    (table[kbps] << 12) |
    (RATE_INDEX[rate] << 10) |
    ((channels === 1 ? 3 : 0) << 6);
  const length = Math.floor(((mpeg === 1 ? 144_000 : 72_000) * kbps) / rate);
  const side =
    mpeg === 1 ? (channels === 1 ? 17 : 32) : channels === 1 ? 9 : 17;
  return { bytes: be(word >>> 0, 4), length, side };
}

/** The info frame: a Xing or Info header, then a LAME tag when `encoder` is given. */
function infoFrame(frame, o) {
  const flags = o.countInTag === null ? 0x0e : 0x0f;
  const count = o.countInTag === null ? zeros(0) : be(o.countInTag, 4);
  const lame =
    o.encoder === null
      ? zeros(0)
      : concat(
          o.encoder.padEnd(9, ' ').slice(0, 9),
          zeros(12),
          be((o.delay << 12) | o.padding, 3),
          zeros(12),
        );
  const body = concat(
    o.tag,
    be(flags, 4),
    count,
    be(0, 4),
    zeros(100),
    be(0, 4),
    lame,
  );
  const tagged = concat(frame.bytes, zeros(frame.side), body);
  return concat(tagged, zeros(frame.length - tagged.length));
}

/** An ID3v2.4 tag of `size` payload bytes, its size syncsafe. */
function id3(size) {
  const safe = [21, 14, 7, 0].map((shift) => (size >>> shift) & 0x7f);
  return concat('ID3', Uint8Array.from([4, 0, 0, ...safe]), zeros(size));
}

/**
 * An MP3 of `frames` silent layer III frames after an info frame (unless
 * `tag` is null), behind an ID3v2 tag of `id3Bytes` and before `trailer`.
 */
export function mp3Bytes(options = {}) {
  const o = {
    mpeg: 1,
    rate: 44_100,
    channels: 2,
    kbps: 128,
    frames: 10,
    tag: 'Info',
    encoder: 'LAME3.100',
    delay: 576,
    padding: 1000,
    id3Bytes: 0,
    trailer: zeros(0),
    ...options,
  };
  const frame = header(o);
  const countInTag = o.countInTag === undefined ? o.frames : o.countInTag;
  const audio = concat(frame.bytes, zeros(frame.length - 4));
  return concat(
    o.id3Bytes > 0 ? id3(o.id3Bytes) : zeros(0),
    o.tag === null ? zeros(0) : infoFrame(frame, { ...o, countInTag }),
    ...Array.from({ length: o.frames }, () => audio),
    o.trailer,
  );
}

/** The start of a PNG of `w` × `h` px: its signature and IHDR chunk. */
export function pngBytes(w, h) {
  const signature = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  return concat(
    signature,
    be(13, 4),
    'IHDR',
    be(w, 4),
    be(h, 4),
    Uint8Array.from([8, 6, 0, 0, 0]),
    zeros(4),
  );
}

/** A RIFF WebP holding one `chunk` of `payload`, padded to 30 bytes or more. */
function riff(chunk, payload) {
  const body = concat('WEBP', chunk, le(payload.length, 4), payload);
  return concat(
    'RIFF',
    le(body.length, 4),
    body,
    zeros(Math.max(0, 22 - body.length)),
  );
}

/** The start of a WebP of `w` × `h` px in `kind`: 'VP8X' (extended), 'VP8L' (lossless) or 'VP8 ' (lossy). */
export function webpBytes(kind, w, h) {
  if (kind === 'VP8X')
    return riff('VP8X', concat(zeros(4), le(w - 1, 3), le(h - 1, 3)));
  if (kind === 'VP8L')
    return riff(
      'VP8L',
      concat(Uint8Array.from([0x2f]), le((w - 1) | ((h - 1) << 14), 4)),
    );
  return riff(
    'VP8 ',
    concat(zeros(3), Uint8Array.from([0x9d, 0x01, 0x2a]), le(w, 2), le(h, 2)),
  );
}

/** An ISO BMFF box of `type` around `parts`. */
function box(type, ...parts) {
  const payload = concat(...parts);
  return concat(be(payload.length + 8, 4), type, payload);
}

/** A full box: version and flags, then `parts`. */
function fullBox(type, version, flags, ...parts) {
  return box(type, Uint8Array.from([version]), be(flags, 3), ...parts);
}

/**
 * The header boxes of an AVIF whose primary item 1 has an ispe of
 * `w` × `h` px, listed after a 64 × 32 ispe of item 2 (an alpha or tile),
 * and an irot of `quarters` quarter turns when given.
 */
export function avifBytes(w, h, quarters = null) {
  const properties = [
    fullBox('ispe', 0, 0, be(64, 4), be(32, 4)),
    fullBox('ispe', 0, 0, be(w, 4), be(h, 4)),
    ...(quarters === null ? [] : [box('irot', Uint8Array.from([quarters]))]),
  ];
  const links = quarters === null ? [0x82] : [0x82, 0x03];
  const ipma = fullBox(
    'ipma',
    0,
    0,
    be(2, 4),
    be(2, 2),
    Uint8Array.from([1, 0x81]),
    be(1, 2),
    Uint8Array.from([links.length, ...links]),
  );
  const meta = fullBox(
    'meta',
    0,
    0,
    fullBox('hdlr', 0, 0, be(0, 4), 'pict', zeros(13)),
    fullBox('pitm', 0, 0, be(1, 2)),
    box('iprp', box('ipco', ...properties), ipma),
  );
  return concat(box('ftyp', 'avif', be(0, 4), 'mif1avif'), meta);
}

/** The start of a WOFF2 font. */
export function woff2Bytes() {
  return concat('wOF2', zeros(44));
}
