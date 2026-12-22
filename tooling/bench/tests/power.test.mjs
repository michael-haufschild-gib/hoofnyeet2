import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comparePower } from '../fury/power.mjs';

// Exact numbers for testing the arithmetic only. No lab result ships in a fixture.
function fixture(build, net) {
  return {
    version: 2,
    build,
    target: 'android',
    device: 'fixture',
    runtime: 'fixture-os',
    source: 'external-meter',
    powerMode: 'normal',
    log: 'fixture-replay',
    hz: 60,
    displayHz: 120,
    brightnessPercent: 60,
    volumePercent: 45,
    network: 'offline',
    startThermal: 'nominal',
    profiling: false,
    trials: net.map((added, n) => ({
      id: build + '-' + n,
      staticScreen: { joules: 60, seconds: 120 },
      settledTitle: { joules: 84, seconds: 120 },
      hidden: { seconds: 60, frames: 0, audio: 0, requests: 0 },
      minutes: Array.from({ length: 20 }, (_, i) => ({
        joules: 30 + added,
        frames: 3600 - i,
        missed: i,
        cpuPercent: 12 + n,
        gpuPercent: 20 + i,
        temperatureC: 26 + i / 2,
        throttled: i === 19 && n === 0,
      })),
    })),
  };
}

function pair() {
  return [
    fixture('original', [101, 100, 99]),
    fixture('candidate', [79, 81, 80]),
  ];
}

function command(t, script) {
  const cwd = mkdtempSync(join(tmpdir(), 'fury-power-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const path = fileURLToPath(new URL('../fury/' + script, import.meta.url));
  const args = [path, '--baseline', 'a.json', '--candidate', 'b.json'];
  function run(a, b, ...options) {
    writeFileSync(join(cwd, 'a.json'), JSON.stringify(a));
    writeFileSync(join(cwd, 'b.json'), JSON.stringify(b));
    return execFileSync(process.execPath, [...args, ...options], {
      cwd,
      stdio: 'pipe',
      encoding: 'utf8',
    });
  }
  return { cwd, run };
}

void test('the phone power command keeps a single overheated trial and below-static title readings visible on a passing comparison', (t) => {
  const { cwd, run } = command(t, 'power.mjs');
  const [a, b] = pair();
  b.trials[2].settledTitle.joules = 59;
  Object.assign(b.trials[1].minutes[17], { temperatureC: 46, throttled: true });
  const report = run(a, b, '--check');
  assert.match(
    report,
    /Baseline first → last 5 min · GPU 22\.0% → 37\.0% · 27\.0 °C → 34\.5 °C/,
  );
  assert.match(
    report,
    /Candidate .*hottest minute 46\.0 °C · throttled 2\/60 min · title below static in candidate-2/,
  );
  assert.match(
    report,
    /20\.00% energy reduction · 15\.00% title share · within energy limits/,
  );
  const dir = join(cwd, 'output', 'bench-fury');
  const entries = readdirSync(dir);
  assert.equal(entries.length, 1);
  const results = JSON.parse(
    readFileSync(join(dir, entries[0], 'summary.json'), 'utf8'),
  );
  assert.equal(results.conditions.hz, 60);
  assert.equal(results.conditions.displayHz, 120);
  assert.equal(results.reductionPercent, 20);
  assert.equal(results.titlePercent, 15);
  assert.deepEqual(results.failures, []);
  assert.equal(results.candidate.trials[1].firstThrottledMinute, 18);
  assert.equal(results.candidate.sustained.peakC, 46);
});

void test('a hot finish in just one trial remains visible beside the median of the three final five-minute windows', () => {
  const [a, b] = pair();
  const final = b.trials[1].minutes.slice(-5);
  for (const row of final)
    Object.assign(row, { gpuPercent: 100, temperatureC: 46, throttled: true });
  const { baseline, candidate, failures } = comparePower(a, b);
  assert.deepEqual(failures, []);
  assert.deepEqual(baseline.sustained, {
    first: { gpuPercent: 22, cpuPercent: 13, temperatureC: 27 },
    last: { gpuPercent: 37, cpuPercent: 13, temperatureC: 34.5 },
    throttledMinutes: 1,
    peakC: 35.5,
  });
  assert.deepEqual(candidate.sustained, {
    ...baseline.sustained,
    throttledMinutes: 6,
    peakC: 46,
  });
  assert.deepEqual(
    candidate.trials.map((row) => row.firstThrottledMinute),
    [20, 16, null],
  );
  assert.deepEqual(candidate.trials[1].last, {
    gpuPercent: 100,
    cpuPercent: 13,
    temperatureC: 46,
  });
});

void test('sustained GPU use takes each trial mean before its median so alternating spikes cannot cancel out', () => {
  const [a, b] = pair();
  for (const [i, trial] of b.trials.entries()) {
    for (const [j, minute] of trial.minutes.slice(-5).entries())
      minute.gpuPercent = i === j ? 100 : 20;
  }
  const { candidate } = comparePower(a, b);
  assert.equal(candidate.sustained.last.gpuPercent, 36);
  assert.equal(candidate.byMinute[19].gpuPercent, 20);
});

void test('power comparison subtracts static draw before comparing medians and accepts exact 20% and 15% boundaries', () => {
  const result = comparePower(...pair());
  assert.deepEqual(result.failures, []);
  assert.equal(result.baseline.joulesPerMinute, 100);
  assert.equal(result.candidate.joulesPerMinute, 80);
  assert.equal(result.reductionPercent, 20);
  assert.equal(result.titlePercent, 15);
  assert.equal(result.candidate.byMinute.length, 20);
  assert.deepEqual(result.candidate.byMinute[19], {
    minute: 20,
    joulesAboveStatic: 80,
    frames: 3581,
    missed: 19,
    cpuPercent: 13,
    gpuPercent: 39,
    temperatureC: 35.5,
    throttledTrials: 1,
  });
});

void test('power comparison flags an active hidden frame, voice or fetch even when only one trial leaks', () => {
  for (const field of ['frames', 'audio', 'requests']) {
    const [a, b] = pair();
    b.trials[2].hidden[field] = 1;
    assert.deepEqual(comparePower(a, b).failures, ['hidden.' + field]);
  }
});

void test('power comparison reports warm title drain separately from smaller gains and skipped presentation slots', () => {
  const [a, b] = pair();
  for (const trial of b.trials) {
    trial.settledTitle.joules = 96;
    for (const minute of trial.minutes) {
      minute.joules += 1;
      minute.frames = 3564;
      minute.missed = 36;
    }
  }
  const result = comparePower(a, b);
  assert.equal(result.reductionPercent, 19);
  assert.deepEqual(result.failures, [
    'reduction',
    'title',
    'candidate.cadence',
  ]);
});

void test('power comparison refuses mismatched conditions, profiled runs and incomplete or malformed observations', () => {
  const checks = [
    [(x) => Object.assign(x, { device: 'other' }), /device/],
    [(x) => Object.assign(x, { log: 'different' }), /log/],
    [(x) => Object.assign(x, { profiling: true }), /profiling/],
    [(x) => Object.assign(x, { hz: 120 }), /hz/],
    [(x) => x.trials.pop(), /three/],
    [(x) => Object.assign(x.trials[2], { id: x.trials[1].id }), /repeat/],
    [(x) => x.trials[0].minutes.pop(), /20/],
    [
      (x) => Object.assign(x.trials[1].minutes[0], { temperatureC: null }),
      /temperatureC/,
    ],
    [
      (x) => Object.assign(x.trials[1].minutes[1], { cpuPercent: 101 }),
      /cpuPercent/,
    ],
    [(x) => Object.assign(x.trials[0].staticScreen, { joules: 900 }), /static/],
    [(x) => Object.assign(x.trials[0].hidden, { requests: -1 }), /requests/],
    [(x) => delete x.trials[0].minutes[11].throttled, /throttled/],
  ];
  for (const [change, reason] of checks) {
    const [a, b] = pair();
    change(b);
    assert.throws(() => comparePower(a, b), reason);
  }
});

void test('power comparison keeps a 30 fps baseline visible and fails the 60 Hz comparison even at half power', () => {
  const [a, b] = pair();
  for (const minute of a.trials[2].minutes) {
    minute.frames = 1800;
    minute.missed = 0;
  }
  assert.deepEqual(comparePower(a, b).failures, ['baseline.cadence']);
});

void test('two impossible minutes cannot average out to a matching 60 Hz recording', () => {
  const [a, b] = pair();
  const [first, second] = b.trials[0].minutes;
  Object.assign(first, { frames: 0, missed: 0 });
  Object.assign(second, { frames: 7200, missed: 0 });
  const { failures, candidate } = comparePower(a, b);
  assert.deepEqual(failures, ['candidate.cadence']);
  assert.deepEqual(candidate.trials[0].unmatchedMinutes, [1, 2]);
});

void test('power comparison rejects two spellings of one build and reports title readings below static draw', () => {
  const [a, b] = pair();
  assert.throws(
    () => comparePower(a, { ...b, build: ' original ' }),
    /distinct/,
  );
  b.trials[0].settledTitle.joules = 10;
  assert.deepEqual(comparePower(a, b).candidate.belowStatic, ['candidate-0']);
});

void test('60 fps trials require a matching physical panel rate even when both games cap at 60', () => {
  const [a, b] = pair();
  const { conditions, candidate } = comparePower(a, b);
  assert.equal(conditions.hz, 60);
  assert.equal(conditions.displayHz, 120);
  assert.equal(candidate.trials[0].cadence, true);
  for (const displayHz of [60, undefined, '120', 30, 0])
    assert.throws(() => comparePower(a, { ...b, displayHz }), /displayHz/);
  for (const displayHz of [30, undefined])
    assert.throws(
      () => comparePower({ ...a, displayHz }, { ...b, displayHz }),
      /displayHz/,
    );
  assert.throws(
    () => comparePower(a, { ...b, version: 1 }),
    /version 2.*displayHz/,
  );
});

void test('a meter reporting no energy on a lit screen cannot produce a win', () => {
  for (const source of ['staticScreen', 'settledTitle', 'minutes']) {
    const [a, b] = pair();
    const trial = b.trials[0];
    const row = source === 'minutes' ? trial.minutes[0] : trial[source];
    row.joules = 0;
    assert.throws(() => comparePower(a, b), /joules/);
  }
});

void test('one below-static title reading warns but a negative median fails on either build', () => {
  for (const [index, side] of ['baseline', 'candidate'].entries()) {
    const builds = pair();
    const [first, second] = builds[index].trials;
    first.settledTitle.joules = 59;
    assert.deepEqual(comparePower(...builds).failures, []);
    second.settledTitle.joules = 58;
    const result = comparePower(...builds);
    assert.deepEqual(result.failures, [side + '.belowStatic']);
    assert.deepEqual(result[side].belowStatic, [first.id, second.id]);
  }
});

void test('fractional joules pass both inclusive boundaries but a small excess fails before rounding', () => {
  const [a, b] = pair();
  for (const trial of a.trials)
    for (const row of trial.minutes) row.joules = 130.5;
  for (const trial of b.trials) {
    trial.settledTitle = { joules: 63.09, seconds: 90 };
    for (const row of trial.minutes) row.joules = 110.4;
  }
  const exact = comparePower(a, b);
  assert.equal(exact.reductionPercent, 20);
  assert.equal(exact.titlePercent, 15);
  assert.deepEqual(exact.failures, []);
  for (const trial of b.trials) {
    trial.settledTitle.joules = 63.090000000001;
    trial.minutes[0].joules = 110.400000000001;
  }
  assert.deepEqual(comparePower(a, b).failures, ['reduction', 'title']);
});

function cadence(input, displayHz, hz) {
  const muted = { music: false, effects: false };
  Object.assign(input, { version: 'handset-1', displayHz, hz, ...muted });
  for (const trial of input.trials)
    for (const row of trial.minutes) row.frames = hz * 60 - row.missed;
}

void test('the handset diagnostic keeps a panel change visible at 60 fps and refuses release qualification', (t) => {
  const { run } = command(t, 'handset.mjs');
  const [a, b] = pair();
  assert.throws(() => run(a, b), /handset-1/);
  cadence(a, 120, 60);
  cadence(b, 60, 60);
  b.trials[1].staticScreen.joules = 100;
  const result = JSON.parse(run(a, b));
  assert.equal(result.kind, 'handset-diagnostic');
  assert.equal(result.eligibleForRelease, false);
  assert.deepEqual(result.changedRates, ['displayHz']);
  assert.equal(result.arms[1].grossJoulesPerMinute, 110);
  assert.equal(result.arms[1].joulesPerMinute, 79);
  a.displayHz = 60;
  assert.deepEqual(JSON.parse(run(a, b)).changedRates, []);
  assert.throws(() => comparePower(a, b), /version 2/);
  assert.throws(() => run(a, b, '--check'), /Unknown option.*check/);
  b.music = true;
  assert.throws(() => run(a, b), /Unmatched music/);
  Object.assign(b, { music: false, powerMode: 'saver' });
  assert.throws(() => run(a, b), /Unmatched powerMode/);
  Object.assign(b, { powerMode: 'normal', hz: 61 });
  assert.throws(() => run(a, b), /hz is outside/);
});

void test('handset diagnostics count fractional and reduced frame targets and flag compensating slot errors', (t) => {
  const { run } = command(t, 'handset.mjs');
  for (const hz of [72, 48, 82.5, 55]) {
    const [a, b] = pair();
    const panel = hz === 72 || hz === 48 ? 144 : 165;
    cadence(a, panel, panel);
    cadence(b, panel, hz);
    if (hz === 48 || hz === 55)
      for (const arm of [a, b]) arm.powerMode = 'saver';
    const slip = Math.ceil((hz * 60) / 100);
    b.trials[2].minutes[5].frames += slip;
    b.trials[2].minutes[6].frames -= slip;
    const { arms, changedRates } = JSON.parse(run(a, b));
    assert.deepEqual(changedRates, ['hz']);
    assert.equal(arms[0].trials[0].cadence, true);
    assert.equal(arms[1].trials[1].cadence, true);
    assert.equal(arms[1].trials[2].cadence, false);
    assert.deepEqual(arms[1].trials[2].unmatchedMinutes, [6, 7]);
  }
});
