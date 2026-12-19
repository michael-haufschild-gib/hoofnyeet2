import assert from 'node:assert/strict';
import test from 'node:test';
import { comparePower } from '../fury/power.mjs';

// Exact numbers for testing the arithmetic only. No lab result ships in a fixture.
function fixture(build, net) {
  return {
    version: 1,
    build,
    target: 'android',
    device: 'fixture',
    runtime: 'fixture-os',
    source: 'external-meter',
    powerMode: 'normal',
    log: 'fixture-replay',
    hz: 60,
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
    [
      (x) => {
        x.device = 'other';
      },
      /device/,
    ],
    [
      (x) => {
        x.log = 'different';
      },
      /log/,
    ],
    [
      (x) => {
        x.profiling = true;
      },
      /profiling/,
    ],
    [
      (x) => {
        x.hz = 120;
      },
      /hz/,
    ],
    [
      (x) => {
        x.trials.pop();
      },
      /three/,
    ],
    [
      (x) => {
        x.trials[2].id = x.trials[1].id;
      },
      /repeat/,
    ],
    [
      (x) => {
        x.trials[0].minutes.pop();
      },
      /20/,
    ],
    [
      (x) => {
        x.trials[1].minutes[0].temperatureC = null;
      },
      /temperatureC/,
    ],
    [
      (x) => {
        x.trials[1].minutes[1].cpuPercent = 101;
      },
      /cpuPercent/,
    ],
    [
      (x) => {
        x.trials[0].staticScreen.joules = 900;
      },
      /static/,
    ],
    [
      (x) => {
        x.trials[0].hidden.requests = -1;
      },
      /requests/,
    ],
    [
      (x) => {
        delete x.trials[0].minutes[11].throttled;
      },
      /throttled/,
    ],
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
