/**
 * MP3 facts the catalog records: rate, channels, and the encoder delay and
 * padding from the LAME tag of the first frame (the Xing or Info header
 * LAME and FFmpeg write), so audio can line a track's first beat up with
 * the sim whether or not the browser's decoder honours the tag.
 */

/** Samples of delay every MPEG layer III decoder adds before the encoder's own delay. */
export const DECODER_DELAY = 529;

/** Sample rates by the header's version bits, then its rate index. */
const RATES = {
  3: [44_100, 48_000, 32_000],
  2: [22_050, 24_000, 16_000],
  0: [11_025, 12_000, 8000],
};

/** Encoder strings whose tag carries delay and padding (the ones FFmpeg trusts). */
const TAGGED_ENCODERS = /^(?:LAME|Lavf|Lavc)/;

/** The optional fields of a Xing header: its flag bit, then its length in bytes (frames, bytes, TOC, quality). */
const XING_FIELDS = [
  [1, 4],
  [2, 4],
  [4, 100],
  [8, 4],
];

/** How far past the ID3 tag the first frame may start. */
const SYNC_WINDOW = 64 * 1024;

/**
 * How layer III frames are laid out, by MPEG version: kbit/s by bitrate
 * index, the bytes-per-frame factor, samples per frame, and bytes of side
 * information after the header by channel count.
 */
const LAYOUTS = {
  mpeg1: {
    kbps: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    factor: 144_000,
    samples: 1152,
    side: { 1: 17, 2: 32 },
  },
  mpeg2: {
    kbps: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
    factor: 72_000,
    samples: 576,
    side: { 1: 9, 2: 17 },
  },
};

/** The fields of a 32-bit frame header word, or null when it is no layer III header. */
function headerFields(word) {
  const fields = {
    version: (word >>> 19) & 3,
    bitrate: (word >>> 12) & 15,
    rateIndex: (word >>> 10) & 3,
    padding: (word >>> 9) & 1,
    channels: ((word >>> 6) & 3) === 3 ? 1 : 2,
  };
  const layerThree = word >>> 21 === 0x7ff && ((word >>> 17) & 3) === 1;
  const known =
    fields.version !== 1 &&
    fields.rateIndex !== 3 &&
    fields.bitrate > 0 &&
    fields.bitrate < 15;
  return layerThree && known ? fields : null;
}

/**
 * The layer III frame header at `at`, or null when none starts there:
 * {version, rate, channels, samples (per frame), length (bytes), side
 * (bytes of side information after the header)}.
 */
export function frameHeader(bytes, at) {
  if (at + 4 > bytes.length) return null;
  const word = new DataView(bytes.buffer, bytes.byteOffset).getUint32(at);
  const fields = headerFields(word);
  if (fields === null) return null;
  const { version, bitrate, rateIndex, padding, channels } = fields;
  const layout = version === 3 ? LAYOUTS.mpeg1 : LAYOUTS.mpeg2;
  const rate = RATES[version][rateIndex];
  const length =
    Math.floor((layout.factor * layout.kbps[bitrate]) / rate) + padding;
  return {
    version,
    rate,
    channels,
    samples: layout.samples,
    length,
    side: layout.side[channels],
  };
}

/** Bytes of the ID3v2 tag at the start of the file, its footer included; 0 without one. */
function id3Length(bytes) {
  if (
    bytes.length < 10 ||
    bytes[0] !== 0x49 ||
    bytes[1] !== 0x44 ||
    bytes[2] !== 0x33
  )
    return 0;
  const size = [6, 7, 8, 9].reduce(
    (sum, at) => sum * 128 + (bytes[at] & 0x7f),
    0,
  );
  return 10 + size + (bytes[5] & 0x10 ? 10 : 0);
}

/** Where the first frame starts: the first header followed by another header, or by the end. */
function firstFrame(bytes, from) {
  const last = Math.min(bytes.length - 4, from + SYNC_WINDOW);
  for (let at = from; at <= last; at += 1) {
    const header = frameHeader(bytes, at);
    if (header === null) continue;
    const next = at + header.length;
    if (next >= bytes.length || frameHeader(bytes, next) !== null) return at;
  }
  return -1;
}

/** Text of `length` bytes at `at`, as Latin-1. */
function text(bytes, at, length) {
  return String.fromCharCode(...bytes.subarray(at, at + length));
}

/**
 * The Xing or Info header of the frame at `at`, or null: {frames, encoder,
 * delay, padding}; frames, delay and padding are null when it lacks them.
 */
function xingTag(bytes, at, header) {
  const tag = at + 4 + header.side;
  if (text(bytes, tag, 4) === 'VBRI' || text(bytes, at + 36, 4) === 'VBRI')
    throw new Error(
      'it has a VBRI header, which the catalog cannot read; encode it with LAME or FFmpeg',
    );
  if (!['Xing', 'Info'].includes(text(bytes, tag, 4))) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const flags = view.getUint32(tag + 4);
  const frames = flags & 1 ? view.getUint32(tag + 8) : null;
  const lame =
    tag +
    8 +
    XING_FIELDS.reduce(
      (sum, [bit, length]) => (flags & bit ? sum + length : sum),
      0,
    );
  const encoder = text(bytes, lame, 9);
  if (!TAGGED_ENCODERS.test(encoder) || lame + 24 > bytes.length)
    return { frames, encoder: null, delay: null, padding: null };
  const packed =
    (bytes[lame + 21] << 16) | (bytes[lame + 22] << 8) | bytes[lame + 23];
  return { frames, encoder, delay: packed >>> 12, padding: packed & 0xfff };
}

/** Audio frames from `at` on, stopping at the first byte that starts no frame (an ID3v1 or APE tag). */
function countFrames(bytes, at, header) {
  let frames = 0;
  let next = at;
  let found = frameHeader(bytes, next);
  while (found !== null && found.rate === header.rate) {
    frames += 1;
    next += found.length;
    found = frameHeader(bytes, next);
  }
  return frames;
}

/**
 * The MP3 in `bytes` as the catalog records it: {rate, channels, samples,
 * delaySamples, paddingSamples, frames, encoder}. samples is the music the
 * encoder was given; a tag-blind decoder adds delaySamples before it (the
 * encoder delay plus DECODER_DELAY) and paddingSamples after (the encoder
 * padding less DECODER_DELAY). Both are 0 without a LAME tag, which leaves
 * every decoded sample counted as music. Throws an Error saying what is
 * wrong with a file that is no layer III MP3, or whose tag counts frames
 * the file does not hold.
 */
export function mp3Info(bytes) {
  const start = firstFrame(bytes, id3Length(bytes));
  if (start < 0) throw new Error('no MPEG layer III frame starts it');
  const header = frameHeader(bytes, start);
  const tag = xingTag(bytes, start, header);
  const audio = tag === null ? start : start + header.length;
  const frames = countFrames(bytes, audio, header);
  if (tag !== null && tag.frames !== null && tag.frames !== frames)
    throw new Error(
      `its Xing tag counts ${tag.frames} frames, but it holds ${frames}`,
    );
  const total = frames * header.samples;
  const lame = tag !== null && tag.delay !== null ? tag : null;
  const delaySamples = lame === null ? 0 : lame.delay + DECODER_DELAY;
  const paddingSamples =
    lame === null ? 0 : Math.max(0, lame.padding - DECODER_DELAY);
  return {
    rate: header.rate,
    channels: header.channels,
    samples: total - delaySamples - paddingSamples,
    delaySamples,
    paddingSamples,
    frames,
    encoder: tag?.encoder ?? null,
  };
}
