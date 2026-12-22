import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Applier,
  Mixer,
  planCue,
} from '../../../../../packages/audio/src/index';
import { stream } from '../../../../../packages/core/src/index';
import { HOST_VOICES } from '../../../../../packages/host/src/index';
import {
  FakeAudioBuffer,
  FakeAudioContext,
  FakeFrames,
} from '../../../../../packages/testkit/src/index';
import { FURY_CUES, type FuryCue } from '../../../src/audio/cues';
import { openingSounds } from '../../../src/audio/stream';
import { standardRoute } from '../../../src/sim/content/realms';
import { createFury } from '../../../src/sim/sim';
import {
  sheetPath,
  stageParts,
  stopArt,
} from '../../../src/view/players/program';

void test('the flume keeps the bubble cel, arm and recorded splash even on the second and third circuits', () => {
  const s = createFury({ seed: 40 });
  s.route = standardRoute();
  const arm = stageParts(18);
  if (!arm) throw new Error('Missing arm');
  for (const stop of [17, 41, 65]) {
    const paths = stopArt(s.route, stop, 'opening');
    assert.equal(paths.has(sheetPath('kit-bubbles')), true);
    assert.equal(paths.has(arm), true);
    assert.equal(openingSounds(s, stop).includes('water'), true);
  }
  const cue = FURY_CUES.named['flume-breach'];
  assert.equal(cue.sound, 'water');
  assert.equal(cue.max, 1);
  assert.ok((cue.gapMs ?? 0) >= 600);
});

const CONTACTS: readonly FuryCue[] = [
  'kick-good',
  'kick-perfect',
  'parry',
  'boss-wind',
  'boss-slam',
  'kill-pinata',
  'smack',
  'hurt',
  'boss-cheer',
  'kill-rupture',
  'kill-tank',
  'kill-shot',
  'kill-splat',
  'splinter',
  'blast',
];

async function rush(last: FuryCue) {
  const page = new FakeFrames(1000);
  const context = new FakeAudioContext({ page, autoplay: 'allowed' });
  await context.settle();
  const water = new FakeAudioBuffer(1, 62400, 48000);
  const contact = new FakeAudioBuffer(1, 48000, 48000);
  const mix = new Applier(
    context,
    new Mixer(context),
    (sound) => (sound === 'water' ? water : contact),
    HOST_VOICES,
  );
  const s = createFury({ seed: 71933 });
  s.stop = 41;
  const play = (cue: FuryCue) => {
    const at = { cue, key: cue, whenS: 0 };
    const plan = planCue(
      FURY_CUES.named[cue],
      undefined,
      s,
      at,
      stream(71933, cue),
    );
    if (!plan) throw new Error('Missing cue ' + cue);
    return mix.play(plan);
  };
  for (const cue of CONTACTS) play(cue);
  play(last);
  assert.equal(mix.count('sfx'), 16);
  page.frame(1100);
  return { play, mix, context, water };
}

void test('the flood displaces one spare coin tail while the rocket yields and all fifteen impacts keep playing', async () => {
  const { play, mix, context, water } = await rush('coins-few');
  assert.equal(play('flume-breach'), 'capped');
  assert.equal(FURY_CUES.named['flume-dive']?.sound, 'water');
  assert.equal(play('flume-dive'), 'scheduled');
  assert.equal(mix.count('sfx'), 16);
  assert.equal(context.started.length, 17);
  assert.equal(context.started[16]?.buffer, water);
  assert.deepEqual(
    context.started.flatMap((voice, i) => (voice.stopAt === null ? [] : [i])),
    [15],
  );
});

void test('the flood yields to sixteen active impacts without cutting a kick or windup', async () => {
  const { play, mix, context } = await rush('kill-squish');
  assert.equal(FURY_CUES.named['flume-dive']?.priority, 1);
  assert.equal(play('flume-dive'), 'capped');
  assert.equal(mix.count('sfx'), 16);
  assert.equal(context.started.length, 16);
  assert.equal(context.started.filter((v) => v.stopAt !== null).length, 0);
});
