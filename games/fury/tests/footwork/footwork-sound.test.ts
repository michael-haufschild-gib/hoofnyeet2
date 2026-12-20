import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { planCue } from '../../../../packages/audio/src/index';
import { stream } from '../../../../packages/core/src/index';
import { FakeGainNode } from '../../../../packages/testkit/src/index';
import { soundHall } from '../opening/sound-room';
import { FURY_CUES } from '../../src/audio/cues';
import { FOOTWORK_SOUNDS, startFootworkSound } from '../../src/audio/footwork';
import { FURY_SOUNDS } from '../../src/audio/ids';
import { levelSounds } from '../../src/audio/stream';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { FOOT_STARTS, FOOT_ENDS } from '../../src/sim/types/footwork';
import { commandShow } from '../../src/sim/types/command';

async function stage(t: TestContext, enabled = true) {
  const { frames, context, engine, audio } = await soundHall(t);
  if (enabled)
    for (const id of FOOTWORK_SOUNDS)
      await engine.sounds.decode(id, new Uint8Array(2400), {
        group: 'run',
        use: 'effect',
      });
  await context.settle();
  return { audio, engine, context, frames };
}

void test('all fifty scores place a dry recorded attack on every command strike in either direction', async (t) => {
  const { audio, engine, context } = await stage(t);
  const heard = new Set<string>();
  const scripts = new Set<string>();
  for (const family of FOOT_STARTS)
    for (const finish of FOOT_ENDS) {
      const code = `${family}.${finish}` as const;
      const { strikes } = commandShow(code);
      for (const side of [-1, 1] as const) {
        const at = context.started.length;
        const stop = startFootworkSound(audio, code, side);
        const foley = context.started.slice(at);
        assert.ok(foley.length >= 2 && foley.length <= 8, code);
        assert.equal(foley[0]?.startAt, 0, code);
        for (const { tick } of strikes)
          assert.equal(
            foley.filter((s) => s.startAt === tick * STEP).length,
            1,
            code,
          );
        const ids = [];
        for (const note of foley) {
          const id = FOOTWORK_SOUNDS.find(
            (k) => engine.sounds.buffer(k) === note.buffer,
          );
          if (!id) assert.fail('Unlisted voice');
          ids.push(id);
          heard.add(id);
          assert.deepEqual([note.offset, note.loop], [0, false], code);
          assert.ok(
            note.playbackRate.value >= 0.6 && note.playbackRate.value <= 2,
            code,
          );
          const gain = note.outputs[0];
          if (!(gain instanceof FakeGainNode)) assert.fail('No gain');
          assert.ok(gain.gain.value > 0 && gain.gain.value <= 0.9, code);
        }
        scripts.add(ids.join('/'));
        stop();
      }
    }
  assert.deepEqual([...heard].sort(), [...FOOTWORK_SOUNDS].sort());
  assert.equal(scripts.size, 50);
});

void test('the gunner loads once and answers all six recoil ticks even on an immediate replay', async (t) => {
  const { audio, engine, context, frames } = await stage(t);
  const first = startFootworkSound(audio, 'LLXRR.RX', -1);
  frames.ms += 20;
  first();
  const at = context.started.length;
  const second = startFootworkSound(audio, 'LLXRR.RX', 1);
  first();
  const run = context.started.slice(at);
  assert.equal(run[0]?.buffer, engine.sounds.buffer('equip'));
  assert.deepEqual(
    run
      .filter((n) => n.buffer === engine.sounds.buffer('fury-clincher'))
      .map((n) => n.startAt),
    [54, 70, 86, 159, 175, 191].map((tick) => 0.02 + tick * STEP),
  );
  assert.equal(run.filter((n) => n.stopAt !== null).length, 0);
  second();
  assert.equal(run.filter((n) => n.stopAt === 0.02).length, 7);
});

void test('a muted award or missing recording leaves no delayed replay when effects return', async (t) => {
  const { audio, engine, context } = await stage(t, false);
  const release = startFootworkSound(audio, 'LLRR.LL', 1);
  await engine.sounds.decode('stamp', new Uint8Array(2400), {
    group: 'run',
    use: 'effect',
  });
  audio.setMix({ music: true, effects: false });
  const muted = startFootworkSound(audio, 'LLRR.LL', 1);
  audio.setMix({ music: true, effects: true });
  muted();
  release();
  assert.equal(context.started.length, 0);
  const fresh = startFootworkSound(audio, 'LLRR.LL', 1);
  assert.deepEqual(
    context.started.map((s) => s.startAt),
    [46 * STEP],
  );
  fresh();
});

void test('every practice recording already belongs to the ordinary fight at each of 120 stops', () => {
  const s = createFury({ seed: 11, tutorial: true });
  const effects = new Set<string>(FURY_SOUNDS);
  assert.deepEqual(
    FOOTWORK_SOUNDS.filter((id) => !effects.has(id)),
    [],
  );
  for (let stop = 0; stop < 120; stop++) {
    s.stop = stop;
    const loaded = new Set(levelSounds(s));
    assert.deepEqual(
      FOOTWORK_SOUNDS.filter((id) => !loaded.has(id)),
      [],
      String(stop),
    );
  }
});

void test('marked special fire leaves the stage its own score and an ordinary quake keeps its original sound', () => {
  const s = createFury({ seed: 11 });
  const rule = FURY_CUES.on.special;
  if (!rule) assert.fail('No special');
  const event = { type: 'special', stage: 'fire', id: 'quake' } as const;
  const at = { cue: 'special', key: 'special:40', whenS: 1 };
  assert.equal(
    planCue(rule, event, s, at, stream(11, 'special', 40))?.sound,
    'assquake',
  );
  assert.equal(
    planCue(
      rule,
      { ...event, footwork: { code: 'LLRR.LL', side: 1 } },
      s,
      at,
      stream(11, 'special', 40),
    ),
    null,
  );
});
