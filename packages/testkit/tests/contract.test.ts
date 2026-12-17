import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as entry from '../src/index.ts';

void test('@kiln/testkit may use every package and catalog entry, and exports the package contract, every port fake, ManualClock, scavenges and the sim tooling', () => {
  const problems = entry.packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    [
      'FakeAudioBuffer',
      'FakeAudioContext',
      'FakeAudioNode',
      'FakeAudioParam',
      'FakeBitmap',
      'FakeBufferSource',
      'FakeCaps',
      'FakeCompressorNode',
      'FakeFrames',
      'FakeGainNode',
      'FakeHaptics',
      'FakeInput',
      'FakeKv',
      'FakeLifecycle',
      'FakeMedia',
      'FakePlatform',
      'FakePlatformInput',
      'FakeRenderHost',
      'FakeUploads',
      'FakeViewport',
      'FakeWaveShaperNode',
      'ManualClock',
      'arb',
      'bootstrap',
      'checkGolden',
      'divergence',
      'fakeFont',
      'fakePicture',
      'packageContractProblems',
      'playSim',
      'scavenges',
      'statePath',
      'summaryDiff',
      'sweep',
    ],
  );
  assert.deepEqual(problems, []);
});
