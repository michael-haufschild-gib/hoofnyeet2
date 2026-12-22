import assert from 'node:assert/strict';
import test from 'node:test';
import { profileSummary } from '../fury/report.mjs';
import { profileOptions } from '../fury/options.mjs';

function sample(i) {
  const line = () => ({ cap: 500, peak: 380 });
  const code = { body: 40 * 1024 * 1024, shippingBody: 200 * 1024 };
  return {
    id: 'first-' + i + '-cold',
    name: 'first',
    cache: 'cold',
    source: 'recording',
    simHz: 120,
    scriptedHitTick: 515,
    errors: [],
    missing: [],
    album: {
      title: { sizes: { code }, unmatched: [] },
      control: {
        sizes: { code },
        shippingBody: 2 * 1024 * 1024,
        transferSize: 51 * 1024 * 1024,
        unmatched: [],
      },
    },
    ms: {
      title: 775,
      control: 2690,
      titleToControl: 1915,
      hitPresented: 6900,
      scheduled: 2512,
      onsetEstimate: 2660,
    },
    frames: {
      all: {
        frames: 601,
        intervalMs: { p95: 17, p99: 19 },
        missedPercent: 0.1,
        mainMs: { p95: 6 },
      },
      first10: { complete: true },
    },
    input: { live: { nextFrameMs: { n: 0, p95: null } } },
    clock: { errorMs: { n: 540, p95: 2 } },
    memory: {
      audio: line(),
      encodedAudio: line(),
      gpu: line(),
      imageCopies: line(),
    },
  };
}
function results(rows, params = {}) {
  const options = {
    net: 'fast',
    cache: 'cold',
    hz: 60,
    names: ['first'],
    runs: rows.length,
    ...params,
  };
  return profileSummary(rows, options)['first/cold'];
}

void test('launch reports one outlying start in 30 without failing the p95 budget', () => {
  const rows = Array.from({ length: 30 }, (_, i) => sample(i + 1));
  rows[0].ms.title = 1547;
  const group = results(rows);
  assert.equal(group.checks.titleMs.over, 1);
  assert.equal(group.checks.titleMs.p95, 775);
  assert.deepEqual(group.above, []);
  rows[29].ms.title = 1421;
  assert.deepEqual(results(rows).above, ['titleMs']);
});

void test('one memory overrun fails even if every p95 timing stays within budget', () => {
  const rows = Array.from({ length: 30 }, (_, i) => sample(i + 1));
  rows[3].memory.gpu.peak = 501;
  assert.deepEqual(results(rows).above, ['gpuPeak']);
});

void test('a single compressed recording overrun fails the group and a missing peak leaves evidence incomplete', () => {
  const rows = Array.from({ length: 30 }, (_, i) => sample(i + 1));
  const trial = rows[4];
  trial.memory.encodedAudio.peak = 500;
  assert.deepEqual(results(rows).above, []);
  trial.memory.encodedAudio.peak++;
  const over = results(rows);
  assert.deepEqual(over.above, ['encodedAudioPeak']);
  assert.equal(over.checks.encodedAudioPeak.over, 1);
  delete trial.memory.encodedAudio;
  assert.equal(results(rows).missing, 1);
});

void test('launch checks projected release bodies and cannot pass an unmatched paid file', () => {
  const row = sample(1);
  const group = results([row]);
  assert.equal(group.checks.controlWire.max, 2 * 1024 * 1024);
  assert.equal(group.checks.titleCodeBody.max, 200 * 1024);
  assert.equal(group.missing, 0);
  row.album.control.shippingBody = null;
  row.album.control.unmatched.push('/oops.js');
  assert.equal(results([row]).missing, 1);
});

void test('a full first farm over 3 MiB reports a stretch goal while real control times and code limits stay visible', () => {
  const row = sample(1);
  const ceiling = 3 * 1024 * 1024;
  const control = row.album.control;
  control.shippingBody = ceiling;
  assert.deepEqual(results([row]).stretch, []);
  control.shippingBody = 9_630_884;
  const report = results([row]);
  assert.deepEqual(report.stretch, ['controlWire']);
  assert.deepEqual(report.above, []);
  assert.equal(report.checks.controlWire.budget, ceiling);
  assert.equal(report.checks.controlWire.max, 9_630_884);
  assert.equal(report.checks.controlWire.over, 1);
  assert.equal(report.checks.controlWire.failed, false);
  assert.equal(report.checks.controlMs.p95, 2690);
  row.ms.control = 3010;
  control.sizes.code = { ...control.sizes.code, shippingBody: 930_000 };
  assert.deepEqual(results([row]).above, ['controlMs', 'controlCodeBody']);
});

void test('the live phone path reports its own byte goal and a warm start never borrows the cold download', () => {
  const row = sample(1);
  row.name = 'live';
  row.ms.resume = 210;
  row.album.control.shippingBody = 9_630_884;
  const pair = profileSummary([row, { ...row, cache: 'warm' }], {
    net: 'fast',
    cache: 'pair',
    hz: 60,
    names: ['live'],
    runs: 1,
  });
  assert.deepEqual(pair['live/cold'].stretch, ['controlWire']);
  assert.deepEqual(pair['live/cold'].above, []);
  assert.deepEqual(pair['live/warm'].stretch, []);
});

void test('a missing control time, empty frame trace or missing music readings are flagged separately', () => {
  const row = sample(1);
  row.ms.control = null;
  row.frames.all.frames = 1;
  row.clock.errorMs.p95 = null;
  const group = results([row]);
  assert.equal(group.missing, 3);
  assert.deepEqual(group.incomplete[0].reasons, [
    'controlMs',
    'gameplay frames',
    'music95Ms',
  ]);
});

void test('launch leaves a short or capped run visible and ineligible for 60 Hz acceptance', () => {
  const row = sample(1);
  row.frames.first10.complete = false;
  const group = results([row], { hz: 30 });
  assert.deepEqual(group.incomplete[0].reasons, [
    'first ten seconds',
    'below 60 Hz',
  ]);
});

void test('one percent missed and a late presentation fail pacing even on an otherwise good run', () => {
  const row = sample(1);
  row.frames.all.missedPercent = 1;
  row.ms.hitPresented = 7310;
  assert.deepEqual(results([row]).above, ['hitMs', 'missedPercent']);
});

void test('a failed cold member cannot erase its warm counterpart from the requested denominator', () => {
  const row = {
    name: 'first',
    id: 'first-1-cold',
    cache: 'cold',
    errors: ['Load failed'],
  };
  const summary = profileSummary([row], {
    net: 'local',
    hz: 60,
    runs: 1,
    names: ['first'],
    cache: 'pair',
  });
  assert.equal(summary['first/cold'].errors.length, 1);
  const warm = summary['first/warm'];
  assert.equal(warm.samples, 0);
  assert.equal(warm.expected, 1);
  assert.equal(warm.missing, 1);
});

void test('profile options preserve the observed power mode and reject a blank device label', () => {
  const options = profileOptions('launch', [
    '--power-mode',
    'low',
    '--device',
    'local-iphone',
  ]);
  assert.equal(options.powerMode, 'low');
  assert.throws(() => profileOptions('play', ['--device', '  ']), /device/);
});

void test('a 120 Hz display halves the live input proxy budget while gameplay still targets 60 fps', () => {
  const row = sample(1);
  row.name = 'live';
  row.source = 'live';
  row.ms.resume = 100;
  row.input.live.nextFrameMs = { n: 2, p95: 33 };
  const run = (...flags) => {
    const options = profileOptions('launch', [
      '--scenario',
      'live',
      '--cache',
      'cold',
      '--hz',
      '60',
      ...flags,
    ]);
    return profileSummary([row], options)['live/cold'];
  };
  const normal = run();
  assert.equal(normal.checks.input95Ms.budget, 50);
  assert.deepEqual(normal.above, []);
  const capped = run('--display-hz', '120');
  assert.equal(capped.checks.input95Ms.budget, 25);
  assert.equal(capped.checks.input95Ms.proxy, 'event-to-next-stage-start');
  assert.deepEqual(capped.above, ['input95Ms']);
  assert.equal(capped.missing, 0);
  const { input95Ms: _before, ...before } = normal.checks;
  const { input95Ms: _after, ...after } = capped.checks;
  assert.deepEqual(after, before);
  row.input.live.nextFrameMs.p95 = 25;
  assert.deepEqual(run('--display-hz', '120').above, []);
});

void test('the display rate defaults to the gameplay rate and rejects an impossible split', () => {
  assert.equal(profileOptions('play', ['--hz', '90']).displayHz, 90);
  for (const rate of ['0', 'NaN', '30'])
    assert.throws(
      () => profileOptions('play', ['--display-hz', rate]),
      /display-hz/,
    );
});
