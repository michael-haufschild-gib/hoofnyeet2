import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as entry from '../src/index.ts';

void test('@kiln/testkit may use every package and catalog entry, and exports the package contract, every port fake, ManualClock, scavenges, sceneProbe, the sim tooling and the metronome fixture game', () => {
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
      'METRONOME_BEATS',
      'METRONOME_WINDOW',
      'ManualClock',
      'MetronomeProbe',
      'arb',
      'bootstrap',
      'checkGolden',
      'divergence',
      'fakeFont',
      'fakePicture',
      'metronome',
      'metronomeBeatTick',
      'metronomeBot',
      'metronomeLane',
      'metronomeSim',
      'metronomeTaps',
      'packageContractProblems',
      'playSim',
      'scavenges',
      'sceneProbe',
      'statePath',
      'summaryDiff',
      'sweep',
    ],
  );
  assert.deepEqual(problems, []);
});
