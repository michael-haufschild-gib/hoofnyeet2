import type { MixBuffer } from './mixer.ts';

// ID3v2 stores its byte length in four seven-bit digits, excluding the header.
function firstFrame(bytes: Uint8Array) {
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return 0;
  let size = 0;
  for (let i = 6; i < 10; i++) {
    const digit = bytes[i];
    if (digit === undefined || digit > 127) return bytes.length;
    size = size * 128 + digit;
  }
  return 10 + size + ((bytes[5] ?? 0) & 0x10 ? 10 : 0);
}

const RELEASE_S = 0.008;
// Firefox may discard the compressor's final 6 ms when its last source ends.
// Leave silent samples to carry the fade through even at double speed.
const SILENCE_S = 0.014;
const MPEG_RATES = [44_100, 48_000, 32_000];

/** The recorded rate and the bounds of an MP3 decoded without gapless trimming. */
export interface RecordingFormat {
  readonly rate: number;
  readonly samples: number;
  readonly encoderDelay: number;
  readonly padding: number;
}

const UNKNOWN = { rate: 0, samples: 0, encoderDelay: 0, padding: 0 };

// Xing's optional frame count, file size, seek table and quality precede the LAME tag.
function paddingOf(data: DataView, at: number) {
  if (at + 12 > data.byteLength) return null;
  // Only Xing and Info frame tables carry the encoder and padding fields here.
  const signature = data.getUint32(at);
  if (signature !== 0x58696e67 && signature !== 0x496e666f) return null;
  const flags = data.getUint32(at + 4);
  if (!(flags & 1)) return null;
  const encoder =
    at + 12 + (flags & 2 ? 4 : 0) + (flags & 4 ? 100 : 0) + (flags & 8 ? 4 : 0);
  if (encoder + 24 > data.byteLength) return null;
  // Accept the same LAME, Lavc and Lavf tags as the catalog reader.
  const label = data.getUint32(encoder);
  if (label !== 0x4c414d45 && label !== 0x4c617663 && label !== 0x4c617666)
    return null;
  return {
    frames: data.getUint32(at + 8),
    encoderDelay: data.getUint16(encoder + 21) >>> 4,
    padding: data.getUint16(encoder + 22) & 0xfff,
  };
}

function sideBytes(header: number, full: boolean) {
  const mono = (header & 0xc0) === 0xc0;
  if (full) return mono ? 17 : 32;
  return mono ? 9 : 17;
}

function frameRange(
  rate: number,
  full: boolean,
  tag: ReturnType<typeof paddingOf>,
) {
  return {
    rate,
    samples: (tag?.frames ?? 0) * (full ? 1152 : 576),
    encoderDelay: tag?.encoderDelay ?? 0,
    padding: tag?.padding ?? 0,
  };
}

/** Read the first Layer III frame once. Other containers use the device decoder and the decoded length. */
export function recordingFormat(bytes: Uint8Array): RecordingFormat {
  const first = firstFrame(bytes);
  const mpeg = bytes[first + 1] ?? 0;
  const bits = bytes[first + 2] ?? 0xff;
  if (bytes[first] !== 0xff || (mpeg & 0xe6) !== 0xe2 || bits >= 0xf0)
    return UNKNOWN;
  const version = (mpeg >> 3) & 3;
  if (version < 2) return UNKNOWN;
  const base = MPEG_RATES[(bits >> 2) & 3] ?? 0;
  const full = version === 3;
  const rate = full ? base : base / 2;
  const side = sideBytes(bytes[first + 3] ?? 0, full);
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return frameRange(rate, full, paddingOf(data, first + 4 + side));
}

function recordedSpan(buffer: MixBuffer, format: RecordingFormat) {
  const { rate, samples, encoderDelay, padding } = format;
  const full = { lead: 0, limit: buffer.length };
  if (!rate || !padding || encoderDelay + padding >= samples) return full;
  const scale = buffer.sampleRate / rate;
  // WebKit removes decoder lag but can leave the encoder lead and padding
  // in place. Move only a known full-frame decode. Keep intentional silence.
  if (Math.abs(buffer.length - samples * scale) > 1) return full;
  const lead = Math.round(encoderDelay * scale);
  const count = Math.round((samples - encoderDelay - padding) * scale);
  return { lead, limit: Math.min(buffer.length - lead, count) };
}

/** Align a one-shot's first sample and wind down its tail once before sharing it across voices. */
export function prepareOneShot(buffer: MixBuffer, format: RecordingFormat) {
  const { lead, limit } = recordedSpan(buffer, format);
  const end =
    limit -
    Math.min(Math.floor(limit / 4), Math.ceil(buffer.sampleRate * SILENCE_S));
  const length = Math.min(
    end,
    Math.max(2, Math.ceil(buffer.sampleRate * RELEASE_S)),
  );
  if (length === 0) return;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const pcm = buffer.getChannelData(ch);
    if (lead > 0) pcm.copyWithin(0, lead, lead + end);
    for (let i = 1; i < length; i++) {
      const t = i / (length - 1);
      const at = end - 1 - i;
      pcm[at] = (pcm[at] ?? 0) * t * t * (3 - 2 * t);
    }
    pcm.fill(0, end - 1);
  }
}
