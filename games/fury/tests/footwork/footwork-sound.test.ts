import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import { planCue } from '../../../../packages/audio/src/index';
import { stream } from '../../../../packages/core/src/index';
import { FakeGainNode } from '../../../../packages/testkit/src/index';
import { soundHall } from '../opening/sound-room';
import { FURY_CUES } from '../../src/audio/cues';
import {
  billSounds,
  FOOTWORK_SOUNDS,
  startFootworkSound,
} from '../../src/audio/footwork';
import { FURY_SOUNDS } from '../../src/audio/ids';
import { levelSounds } from '../../src/audio/stream';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import {
  FOOT_STARTS,
  FOOT_ENDS,
  powerCount,
  type FootCode,
} from '../../src/sim/types/footwork';
import { commandShow } from '../../src/sim/types/command';

const catalogue: { artifacts: { id: string; duration: number }[] } = JSON.parse(
  readFileSync(
    new URL('../../../../public/audio/manifest.json', import.meta.url),
    'utf8',
  ),
);

async function stage(t: TestContext, enabled = true) {
  const { frames, context, engine, audio } = await soundHall(t);
  if (enabled) {
    // Each byte stands for one frame on this device. The host cap counts both future and sounding voices.
    for (const id of FOOTWORK_SOUNDS) {
      const length = catalogue.artifacts.find(
        (clip) => clip.id === id,
      )?.duration;
      if (!length) assert.fail(id);
      await engine.sounds.decode(
        id,
        new Uint8Array(Math.round(context.sampleRate * length)),
        {
          group: 'run',
          use: 'effect',
        },
      );
    }
  }
  await context.settle();
  return { audio, engine, context, frames };
}

type Cast = Awaited<ReturnType<typeof stage>>;
type Outcome = 'practice' | 'miss' | 'survived' | 'kill';

function playScore(room: Cast, code: FootCode, side: -1 | 1, result: Outcome) {
  const { audio, engine, context, frames } = room;
  const base = frames.ms;
  const zero = context.currentTime;
  const first = context.started.length;
  const mode = result === 'practice' ? 'practice' : 'live';
  const take = startFootworkSound(audio, code, side, mode);
  const { strikes } = commandShow(code);
  let strike = 0;
  for (let tick = 0; tick < 300; tick++) {
    frames.ms = base + tick * STEP * 1000;
    if (tick === strikes[strike]?.tick) {
      if (result === 'survived' || result === 'kill') {
        take.hit(strike, false);
        take.hit(strike, result === 'kill');
        take.hit(strike, result === 'kill');
      }
      strike++;
    }
    take.resume(tick * STEP);
  }
  const score = context.started.slice(first).map((n) => {
    const sound = FOOTWORK_SOUNDS.find(
      (id) => engine.sounds.buffer(id) === n.buffer,
    );
    const sample = Math.round(((n.startAt ?? -1) - zero) * context.sampleRate);
    return { sample, sound, rate: n.playbackRate.value, stop: n.stopAt };
  });
  take();
  return score.sort((a, b) => a.sample - b.sample);
}

void test('both lanes of all fifty live scores keep rehearsal timings and withhold injury sounds on empty or surviving targets', async (t) => {
  const room = await stage(t);
  const wounds = ['blood-bag', 'bone-pop', 'boneclatter', 'ribs-rise'];
  for (const side of [-1, 1] as const) {
    let intrinsic = 0,
      touch = 0,
      lethal = 0;
    for (const family of FOOT_STARTS)
      for (const finish of FOOT_ENDS) {
        const code = `${family}.${finish}` as const;
        const full = playScore(room, code, side, 'practice');
        const miss = playScore(room, code, side, 'miss');
        const hit = playScore(room, code, side, 'survived');
        const kill = playScore(room, code, side, 'kill');
        assert.deepEqual(kill, full, code);
        assert.deepEqual(
          hit.filter((n) => wounds.includes(n.sound ?? '')),
          [],
          code,
        );
        assert.deepEqual(
          miss.filter((n) => n.sound === 'splat'),
          [],
          code,
        );
        for (const n of miss)
          assert.deepEqual(
            hit.find((m) => n.sample === m.sample),
            n,
            code,
          );
        for (const { tick } of commandShow(code).strikes) {
          const sample = Math.round(tick * STEP * room.context.sampleRate);
          assert.equal(hit.filter((n) => n.sample === sample).length, 1, code);
        }
        for (const n of hit) {
          const target = full.find((m) => n.sample === m.sample);
          if (!target) assert.fail(code);
          const injury =
            target.sound === 'bone-pop' || target.sound === 'blood-bag';
          assert.deepEqual(
            n,
            injury ? { ...target, sound: 'court-clobber' } : target,
            code,
          );
        }
        intrinsic += miss.length;
        touch += hit.length - miss.length;
        lethal += kill.length - hit.length;
      }
    assert.deepEqual(
      { intrinsic, touch, lethal },
      { intrinsic: 192, touch: 37, lethal: 11 },
    );
  }
});

void test('three live scores on the mobile bus keep the gunner’s belt and all twenty-one recordings intact', async (t) => {
  const { audio, engine, context, frames } = await stage(t);
  const entries = ['LLXRR.RX', 'LRLRL.LRL', 'LRLLX.RX'] as const;
  const open: ReturnType<typeof startFootworkSound>[] = [];
  const base = frames.ms;
  for (let tick = 0; tick <= 416; tick++) {
    frames.ms = base + tick * STEP * 1000;
    context.finish();
    const command = entries[tick / 80];
    if (command) open.push(startFootworkSound(audio, command, 1, 'live'));
    for (const [i, take] of open.entries()) {
      const age = tick - i * 80;
      if (i === 2 && age === 239) take.hit(2, true);
      take.resume(age * STEP);
    }
  }
  const belt = context.started.find(
    (n) => n.buffer === engine.sounds.buffer('tissue-stretch'),
  );
  assert.equal(belt?.stopAt, null);
  assert.equal(context.started.filter((n) => n.stopAt !== null).length, 0);
  assert.deepEqual(
    context.started
      .map((n) => Math.round((n.startAt ?? -1) / STEP))
      .sort((a, b) => a - b),
    [
      0, 54, 70, 80, 86, 112, 117, 146, 159, 160, 175, 182, 191, 223, 223, 278,
      285, 299, 311, 399, 413,
    ],
  );
  for (const take of open) take();
});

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

void test('a muted or retired show cannot reclaim an injury from a later performance', async (t) => {
  const { audio, context, frames } = await stage(t);
  audio.setMix({ music: true, effects: false });
  const muted = startFootworkSound(audio, 'LRLLX.LL', -1, 'live');
  audio.setMix({ music: true, effects: true });
  muted.hit(0, true);
  muted.resume(65 * STEP);
  muted();
  assert.equal(context.started.length, 0);
  const first = startFootworkSound(audio, 'LRLLX.LL', 1, 'live');
  frames.ms += 65 * STEP * 1000;
  first.hit(0, true);
  assert.equal(context.started.length, 3);
  first();
  assert.equal(context.started[2]?.stopAt, context.currentTime);
  assert.ok((context.started[1]?.stopAt ?? -1) > context.currentTime);
  const second = startFootworkSound(audio, 'LRLLX.LL', -1, 'live');
  first.hit(1, true);
  first.resume(185 * STEP);
  first();
  assert.equal(context.started.length, 4);
  assert.equal(context.started[3]?.stopAt, null);
  second();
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

void test('each of 120 stops has every earned and upcoming medal recording before control', () => {
  const s = createFury({ seed: 11, tutorial: true });
  const effects = new Set<string>(FURY_SOUNDS);
  assert.deepEqual(
    FOOTWORK_SOUNDS.filter((id) => !effects.has(id)),
    [],
  );
  for (let stop = 0; stop < 120; stop++) {
    s.stop = stop;
    const loaded = new Set(levelSounds(s));
    const pages = powerCount(s.seed, stop + 1);
    assert.deepEqual(
      billSounds(pages).filter((id) => !loaded.has(id)),
      [],
      String(stop),
    );
    assert.deepEqual(
      FOOTWORK_SOUNDS.filter((id) => !loaded.has(id)).sort(),
      stop === 0 ? ['boing', 'laugh', 'tooth-plink'] : [],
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
