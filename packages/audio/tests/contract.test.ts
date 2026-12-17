import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageContractProblems } from '../../testkit/src/index.ts';
import * as entry from '../src/index.ts';

void test('@kiln/audio may lean on core and assets only, and runs in the page with DOM types', () => {
  const problems = packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    [
      'Applier',
      'AudioEngine',
      'BUS_LEVELS',
      'chainLatency',
      'createAudioClock',
      'createAudioDevice',
      'CUE_LOOKAHEAD_S',
      'Mixer',
      'MUSIC_CUE',
      'musicLead',
      'planCue',
      'planMusic',
      'SoundBank',
      'webAudioContext',
      'wrapLoop',
    ],
  );
  assert.deepEqual(problems, []);
});
