import assert from 'node:assert/strict';
import test from 'node:test';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { shippedRoots } from '../../gates/roots.mjs';
import { furyProfilePlugin } from '../fury/instrument.mjs';
import { collector } from './probe.mjs';
import { launchSample } from '../fury/metrics.mjs';

function measure(probe, rows) {
  const data = probe.collect();
  data.faults = [];
  data.rows = rows;
  data.marks.control0Presented = 100;
  const scenario = { name: 'first', hz: 120, replay: { inputs: [] } };
  return launchSample(data, scenario, 60);
}

function row(stamp, tick, segment = 0) {
  return [stamp, stamp + 1, 1, 0, 2, 0, 1, stamp + 5, tick, 0, 1, segment];
}

void test('pacing isolates startup and pauses, attributes transitions on their tick and keeps live stalls', () => {
  const probe = collector();
  const rows = [
    row(0, 0),
    row(80, 1),
    row(100, 2),
    row(117, 4),
    row(134, 6),
    row(201, 8),
    row(218, 10),
    row(800, 12, 1),
    row(817, 14, 1),
  ];
  probe.tick(4, {}, [{ type: 'phase', phase: 'wave' }]);
  probe.tick(6, {}, [{ type: 'phase', phase: 'lull' }]);
  probe.tick(8, {}, [{ type: 'phase', phase: 'wave' }]);
  probe.tick(10, {}, [{ type: 'phase', phase: 'boss' }]);
  probe.tick(14, {}, [{ type: 'phase', phase: 'clear' }]);
  const { frames } = measure(probe, rows);
  assert.equal(frames.startup.missed, 4);
  assert.equal(frames.all.frames, 7);
  assert.equal(frames.all.segments, 2);
  assert.equal(frames.all.durationMs, 135);
  assert.equal(frames.all.intervalMs.n, 5);
  assert.equal(frames.all.missed, 3);
  assert.deepEqual(frames.all.stalls, [{ tick: 8, intervalMs: 67 }]);
  assert.equal(frames.wave.frames, 2);
  assert.equal(frames.wave.intervalMs.n, 0);
  assert.equal(frames.boss.frames, 2);
  assert.equal(frames.boss.intervalMs.n, 0);
  assert.equal(frames.first10.complete, false);
});

void test('the ten second slice starts at presented controls and reports a complete observation', () => {
  const { frames } = measure(collector(), [
    row(98, 0),
    row(99, 1),
    row(10098, 2),
    row(10099, 3),
  ]);
  assert.equal(frames.first10.frames, 2);
  assert.equal(frames.first10.complete, true);
  assert.equal(frames.all.frames, 3);
});

void test('memory tracks compressed slots and live render owners without stale fit charges', () => {
  const p = collector();
  p.budget({ gpu: 120, imageCopies: 100, audio: 100, encodedAudio: 80 });
  let targets = 20;
  const page = { bytes: () => targets };
  p.watch(page, () => 5);
  p.hold('gpu', 80, 'render:files');
  p.hold('gpu', 55, 'render:level');
  const audio = { entry: { kind: 'audio' } };
  p.charge(audio, { bytes: new Uint8Array(30) });
  p.hold('encodedAudio', 30, 'assets:recordings');
  const song = { ...audio, bytes: new Uint8Array(41) };
  p.charge(audio, song);
  p.hold('encodedAudio', 41, 'assets:recordings');
  p.charge(song);
  p.hold('encodedAudio', -41, 'assets:recordings');
  p.frame(1, 1, 1, 1, 1, 1, 1, 1, false, 1, 1, true, true);
  targets = 10;
  p.release({ gpu: 55 }, 'render:level');
  p.frame(2, 2, 2, 2, 2, 2, 2, 2, false, 0, 1, true, true);
  const d = p.collect();
  assert.equal(d.peak.gpu.peak, 105);
  assert.equal(d.peak.gpu.bytes, 95);
  assert.equal(d.peak.encodedAudio.peak, 71);
  assert.equal(d.peak.encodedAudio.bytes, 30);
  assert.equal(d.pressures.length, 0);
  assert.equal(d.levels[0].route[0], 'farm');
  assert.equal(d.levels[0].checkpoint.tally.score, 19);
});

void test('music distinguishes cue gaps, clock rebases and confirmed reseeks and includes output delay', () => {
  const p = collector();
  const clock = { latencyS: 0.014, source: 'timestamp' };
  p.music(null, false, true);
  p.music(null, true, false);
  p.music(0.018, true, false);
  p.voice({ sound: 'farm', bus: 'music', rate: 1 }, 0.12, 0.008);
  p.track('farm', 'reseek', 'scheduled', clock);
  p.track('farm', 'reseek', 'silent', clock);
  const { clock: c, ms } = measure(p, [row(100, 1)]);
  assert.equal(c.missingFrames, 1);
  assert.equal(c.uncuedFrames, 1);
  assert.equal(c.rebases, 1);
  assert.equal(c.corrections, 1);
  assert.equal(c.errorMs.p95, 18);
  assert.equal(ms.scheduled, 10);
  assert.equal(ms.sourceStartEstimate, 130);
  assert.equal(ms.onsetEstimate, 152);
});

void test('preview promotion adds one bitmap and releases its pixels exactly once on upload and restore', () => {
  const p = collector();
  p.budget({ imageCopies: 70 });
  const slot = { entry: { kind: 'image' } };
  const bytes = new Uint8Array(50);
  p.charge(slot, { bytes });
  slot.bytes = bytes;
  const bitmap = { width: 2, height: 2 };
  p.charge(slot, { bytes, bitmap });
  slot.bitmap = bitmap;
  p.hold('imageCopies', 66, 'render:files');
  p.bitmap(bitmap, -1);
  assert.equal(p.collect().peak.imageCopies.bytes, 50);
  p.bitmap(bitmap, 1);
  p.bitmap(bitmap, -1);
  bitmap.width = 0;
  p.charge(slot);
  const d = p.collect();
  assert.equal(d.peak.imageCopies.bytes, 0);
  assert.equal(d.peak.imageCopies.peak, 66);
  assert.equal(d.pressures.length, 0);
});

void test('title preview never masks the first actual selection or its pre-injection perks', () => {
  const p = collector();
  p.options({ seed: 2 });
  p.mark('play');
  const selected = { seed: 3, perks: ['udder'] };
  p.options(selected, false);
  selected.perks.length = 0;
  p.options({ seed: 4 });
  assert.deepEqual(p.collect().selection, {
    seed: 3,
    perks: ['udder'],
    free: false,
  });
});

void test('releasing a texture never queries another owner midway through its destruction', () => {
  const p = collector();
  p.budget({ gpu: 120 });
  let owners = 10;
  p.watch(
    {
      bytes: () => {
        if (owners === null) throw new Error('read during disposal');
        return owners;
      },
    },
    () => 0,
  );
  p.hold('gpu', 40, 'render:files');
  p.frame(1, 1, 1, 1, 1, 1, 1, 1, false, 0, 1, true, true);
  owners = null;
  p.release({ gpu: 40 }, 'render:files');
  owners = 0;
  const gpu = p.collect().peak.gpu;
  assert.equal(gpu.peak, 50);
  assert.equal(gpu.bytes, 0);
});

void test('the ten second capture waits for an active frame starting after the cutoff even if the previous draw ended at it', () => {
  const probe = collector();
  probe.marks.control0Presented = 538.9;
  const render = (at, paused, draw = true) =>
    probe.frame(at, at, at, at, at, at, at + 2, 1206, paused, 0, 1, draw, draw);
  render(10537.1, false);
  assert.equal(probe.marks.tenSeconds, undefined);
  render(10539, true);
  assert.equal(probe.collect().maintenance[0][12], 'pausedDraw');
  render(10546, false, false);
  assert.equal(probe.marks.tenSeconds, undefined);
  render(10554, false);
  render(10571, false);
  assert.equal(probe.marks.tenSeconds, 10554);
});

void test('a preview of New run retains its own assets when the recorded path is Keep kicking', () => {
  const resume = { seed: 17, stop: 8 };
  const plan = { seed: 17, resume };
  const p = collector({ options: plan, replay: { header: { options: plan } } });
  const other = { seed: 99, resume: null };
  assert.equal(p.preview('fresh', other), other);
  assert.equal(p.preview('continue', { ...plan }), plan);
  assert.deepEqual([...p.collect().failures], []);
  assert.equal(p.collect().selection, null);
});

void test('a live cancellation stays in the trace without manufacturing another kick pose', () => {
  const p = collector();
  p.pose(new Float32Array([1]), 1, 0);
  p.frame(1, 1, 1, 1, 1, 1, 1, 1, false, 0, 1, true, true);
  p.input('L', 8, false);
  p.eligible('L', 10, 11, 8);
  p.action({ step: 10 }, ['L']);
  p.pose(new Float32Array([2]), 1, 11 / 120);
  p.frame(5, 5, 5, 5, 5, 5, 5, 5, false, 0, 1, true, false);
  assert.equal(p.collect().poses.length, 0);
  p.pose(new Float32Array([3]), 1, 11 / 120);
  p.frame(9, 9, 9, 9, 9, 9, 11, 11, false, 0, 1, true, true);
  p.frame(14, 14, 14, 14, 14, 14, 15, 12, false, 0, 1, false, false);
  p.action({ step: 403 }, ['cancel']);
  p.pose(new Float32Array([4]), 1, 11 / 120);
  p.frame(19, 19, 19, 19, 19, 19, 21, 404, false, 0, 1, true, true);
  const data = p.collect();
  assert.equal(data.poses.length, 1);
  assert.equal(measure(p, data.rows).input.live.nextFrameMs.p95, 11);
  assert.deepEqual(Array.from(data.actions[1]), [404, 'cancel', 10, 0]);
});

void test('120 Hz maintenance preserves work and input drops without crediting extra 60 Hz pictures', () => {
  const p = collector({ frames: 7 });
  const pump = (n, allow, shown, dropped = 0) => {
    const t = 100 + n * (1000 / 120);
    const times = [t, t, t + 1, t + 1, t + 2, t + 2, t + 3];
    p.frame(...times, n, false, dropped, 1, allow, shown);
  };
  pump(0, true, true);
  p.mark('kick');
  pump(1, false, false);
  assert.equal(p.marks.kickDraw, undefined);
  pump(2, true, true);
  assert.equal(p.marks.kickDraw, 100 + 1000 / 60 + 3);
  pump(6, true, true);
  pump(7, true, false);
  pump(25, true, true);
  pump(26, false, false, 1);
  const data = p.collect();
  const { frames, input } = measure(p, data.rows);
  assert.equal(data.rendered, 4);
  assert.equal(frames.all.frames, 4);
  assert.equal(frames.all.segments, 2);
  assert.equal(frames.all.missed, 1);
  assert.equal(frames.all.mainMs.max, 6);
  assert.equal(frames.all.runnerMs.max, 2);
  assert.equal(frames.maintenance.cappedMs.n, 2);
  assert.equal(frames.maintenance.coveredMs.n, 1);
  assert.equal(input.dropped, 1);
  pump(27, false, false, 1);
  const { errors } = measure(p, data.rows);
  assert.ok(errors.includes('Truncated frame recording'));
});

void test('the benchmark instruments the live pause and every required producer in the shipped sources', () => {
  const root = join(import.meta.dirname, '..', '..', '..');
  const probe = furyProfilePlugin();
  const sources = shippedRoots(root).map((dir) => dir + '/**/*.{ts,tsx}');
  const changed = new Map();
  for (const file of globSync(sources, { cwd: root })) {
    const path = join(root, file);
    const output = probe.transform(readFileSync(path, 'utf8'), path);
    if (output) changed.set(path, output.code);
  }
  probe.buildEnd(null);
  const ui = (name) => changed.get(join(root, 'games/fury/src/ui', name));
  const host = (name) => changed.get(join(root, 'packages/host/src', name));
  const media = changed.get(join(root, 'packages/assets/src/fetch-entry.ts'));
  const pictures = changed.get(join(root, 'packages/render/src/pictures.ts'));
  assert.match(
    pictures,
    /finally \{\s*if \(bitmap\) \{globalThis\.__furyBench\.bitmap\(bitmap,-1\);bitmap\.close\(\);\}/,
  );
  assert.match(
    ui('fury-app.tsx'),
    /const ticket = loadingTicket\([^;]+, 'launch'\);/,
  );
  assert.match(
    ui('fury-app.tsx'),
    /const progress = globalThis\.__furyBench\.marks\.failed === undefined \? "mediaSet" : "retrySet";/,
  );
  assert.match(
    ui('fury-app.tsx'),
    /ticket\.ready\.subscribe\(count => globalThis\.__furyBench\.mark\(progress \+ count\)\);/,
  );
  assert.match(
    media,
    /await decoded\([^;]+; if\(bitmap\)globalThis\.__furyBench\.decoded\(entry\.url,decoding\);/,
  );
  assert.match(
    media,
    /await picture\([^;]+;globalThis\.__furyBench\.decoded\(slot\.entry\.url,decoding\);/,
  );
  assert.match(
    host('level.ts'),
    /__furyBench\.input\(action,eventMs,!this\.live\);if \(this\.live\) this\.runner\.input/,
  );
  assert.match(ui('title-plan.ts'), /readBoot\(\).*__furyBench\.boot/);
  assert.match(
    ui('fury-app.tsx'),
    /__furyBench\.options\(optionsFor\(plan, save, FURY_BOOT\.seed\),plan\.free\)/,
  );
  assert.match(
    host('run.ts'),
    /__furyBench\.pause\(\);return this\.level\?\.runner\.pause\(effect\.reason\);/,
  );
  assert.match(
    host('pump.ts'),
    /const submitted = performance\.now\(\);render\.render\(presented\);\s*this\.rest\(\);globalThis\.__furyBench\.frame\([^;]*,tier,present,presented\);\s*return result\.stepped;/,
  );
});
