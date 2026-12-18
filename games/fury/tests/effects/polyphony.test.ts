import assert from 'node:assert/strict';
import test from 'node:test';
import { Applier, Mixer, planCue } from '../../../../packages/audio/src/index';
import { stream } from '../../../../packages/core/src/index';
import { HOST_VOICES } from '../../../../packages/host/src/index';
import {
  FakeAudioBuffer,
  FakeAudioContext,
  FakeFrames,
} from '../../../../packages/testkit/src/index';
import { FURY_CUES, type FuryCue } from '../../src/audio/cues';
import { createFury } from '../../src/sim/sim';

/** Decoded lengths of the impacts and multikill tails on the Reef. */
const LENGTHS = {
  kick: 0.65,
  explosion: 1.8,
  splat: 0.9,
  squish: 1.12,
  piano: 2,
  woodbreak: 1.1,
  'wet-baler': 2,
  metalcrash: 1.7,
  sheep: 1.25,
  coin: 0.6,
  crowd: 2.5,
};

async function reef() {
  const page = new FakeFrames(1000);
  const context = new FakeAudioContext({ page, autoplay: 'allowed' });
  await context.settle();
  const sounds = new Map(
    Object.entries(LENGTHS).map(
      ([name, seconds]) =>
        [
          name,
          new FakeAudioBuffer(1, Math.round(seconds * 48000), 48000),
        ] as const,
    ),
  );
  const mix = new Applier(
    context,
    new Mixer(context),
    (sound) => sounds.get(sound) ?? null,
    HOST_VOICES,
  );
  const s = createFury({ seed: 3 });
  const rng = stream(3, 'reef', 18);
  let index = 0;
  return (ms: number, cue: FuryCue) => {
    page.frame(ms + 1000);
    context.finish();
    const at = { cue, key: String(index++), whenS: 0 };
    const plan = planCue(FURY_CUES.named[cue], undefined, s, at, rng);
    if (!plan) throw new Error('missing ' + cue);
    return mix.play(plan);
  };
}

void test('twelve kicks per second still land under a rolling chain of Reef blasts, including the final Perfect', async () => {
  const sound = await reef();
  const kicks = [];
  for (let i = 0; i < 20; i += 1) {
    const ms = Math.round((1000 * i) / 12);
    if (i % 2 === 0) sound(ms, 'blast');
    if (i % 3 === 0) sound(ms, 'smack');
    kicks.push(sound(ms, 'kick-good'));
  }
  assert.deepEqual(kicks, Array(20).fill('started'));
  assert.equal(sound(1667, 'kick-perfect'), 'started');
});

void test('a simultaneous piano stampede shares its attack but the next crash plays, with room for the hoof and the crowd', async () => {
  const sound = await reef();
  const crashes = [];
  for (let i = 0; i < 12; i += 1) {
    crashes.push(sound(0, 'rain-piano'));
    sound(0, 'rain-wood');
    sound(0, 'chipper-wet');
    sound(0, 'chipper-squish');
    sound(0, 'kill-splat');
  }
  assert.deepEqual(crashes, ['started', ...Array(11).fill('gap')]);
  assert.equal(sound(90, 'rain-piano'), 'started');
  assert.equal(sound(90, 'kick-perfect'), 'started');
  assert.equal(sound(90, 'boss-cheer'), 'started');
});
