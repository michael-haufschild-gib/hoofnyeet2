/**
 * Master newly generated ElevenLabs effects from assets/audio/fury.
 * Each job list contains only originals from the corresponding CLI call.
 * Usage: FFMPEG=ffmpeg node scripts/audio/fury.mjs specials
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
const list = process.argv[2];
const folder = 'assets/audio/fury';
const manifest = 'public/audio/manifest.json';
const ledger = JSON.parse(readFileSync(manifest, 'utf8'));
const jobs = JSON.parse(readFileSync(join(folder, list + '.json'), 'utf8'));
const sampleRate = 22050;
const target = -22;
const peakLimit = -5.8;

function measure(file, filter) {
  const bytes = execFileSync(ffmpeg, [
    '-v',
    'error',
    '-i',
    file,
    '-af',
    filter,
    '-ac',
    '1',
    '-ar',
    String(sampleRate),
    '-f',
    'f32le',
    '-',
  ]);
  const points = new Float32Array(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength / 4,
  );
  let peak = 0;
  let sum = 0;
  for (const value of points) {
    peak = Math.max(peak, Math.abs(value));
    sum += value * value;
  }
  const db = (x) => Math.round(200 * Math.log10(x)) / 10;
  return {
    peakDBFS: db(peak),
    meanDBFS: db(Math.sqrt(sum / points.length)),
    duration: Number((points.length / sampleRate).toFixed(3)),
  };
}

function master({ id, prompt, duration }) {
  const filename = id + '.mp3';
  const originalPath = join(folder, filename);
  const path = join('public/audio', filename);
  if (existsSync(path) || ledger.artifacts.some((x) => x.id === id))
    throw new Error('Already published: ' + id);
  const filter = 'highpass=f=64,lowpass=f=9300';
  const raw = measure(originalPath, filter);
  const gain = Math.min(target - raw.meanDBFS, peakLimit - raw.peakDBFS);
  const af = filter + ',volume=' + gain.toFixed(1) + 'dB';
  const staged = join('output/fury-audio', filename);
  mkdirSync('output/fury-audio', { recursive: true });
  execFileSync(ffmpeg, [
    '-v',
    'error',
    '-i',
    originalPath,
    '-map_metadata',
    '-1',
    '-af',
    af,
    '-ac',
    '1',
    '-ar',
    String(sampleRate),
    '-codec:a',
    'libmp3lame',
    '-b:a',
    '64k',
    '-y',
    staged,
  ]);
  const encoded = readFileSync(staged);
  const info = measure(staged, 'anull');
  if (!(info.peakDBFS <= -4 && info.meanDBFS > -36 && info.duration > 0.15))
    throw new Error('Peak or silence check failed for ' + id);
  if (Math.abs(raw.duration - info.duration) > 0.006)
    throw new Error('Timing changed for ' + id);
  console.log(id, info);
  return {
    id,
    filename,
    kind: 'sfx',
    generator: 'elevenlabs text-to-sound-effects convert',
    model: 'eleven_text_to_sound_v2',
    prompt,
    promptInfluence: 0.55,
    originalPath,
    originalDuration: raw.duration,
    durationRequested: duration,
    normalization: af,
    path,
    codec: 'mp3',
    channels: 1,
    sampleRate,
    ...info,
    bytes: encoded.length,
    sha256: createHash('sha256').update(encoded).digest('hex'),
    verified: true,
  };
}

const effects = jobs.map(master);
for (const effect of effects) {
  copyFileSync(
    join('output/fury-audio', effect.filename),
    effect.path,
    constants.COPYFILE_EXCL,
  );
  ledger.artifacts.push(effect);
}
ledger.totalBytes = ledger.artifacts.reduce((n, entry) => n + entry.bytes, 0);
writeFileSync(manifest, JSON.stringify(ledger, null, 2) + '\n');
