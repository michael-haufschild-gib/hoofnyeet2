import assert from 'node:assert/strict';
import test from 'node:test';
import { metronome } from '../../testkit/src/index.ts';
import type { Presenter } from '../src/index.ts';
import {
  game,
  MetronomeProbe,
  type MetronomeTypes,
  rig,
  type Rig,
  settled,
} from './support/rig.ts';

const O = { seed: 7, level: 1 } as const;

/** A presenter whose tick 0 takes `ms` of page time to stage, as a first GPU warm-up does. */
function slowStart(r: Rig, ms: number): Presenter<MetronomeTypes> {
  return {
    name: 'slow-start',
    tick: (_s, _events, t) => {
      if (t.tick === 0) r.platform.frames.ms += ms;
    },
    frame: () => {},
    dispose: () => {},
  };
}

/** A rig whose audio a bare key press unlocked before any run, as the title's click does. */
async function unlocked() {
  const r = rig();
  r.context.gesture(() => r.platform.input.gesture('keydown'));
  await r.context.settle();
  return r;
}

void test('a tick 0 that takes 2 s to stage is no frame gap: the audio clock starts once it is staged, so a frame 20 ms later steps two ticks and the run plays on', async () => {
  const r = await unlocked();
  const probe = new MetronomeProbe('probe');
  const scene = () => [slowStart(r, 2000), probe];
  const run = r.host.start(game([], { clock: 'audio', scene }), O);
  await settled(run);
  r.platform.frame(r.platform.frames.ms + 20);
  const ticks = probe.journal.flatMap((call) =>
    call.hook === 'tick' ? [call.tick] : [],
  );
  assert.deepEqual([ticks, run.status.get().kind], [[0, 1, 2], 'running']);
});

void test("tick 0's cues are placed on the clock its rebase zeroed: a count-in tick due at sim 0.05 s is scheduled 50 ms after the context time staging ended at, not at once", async () => {
  const r = await unlocked();
  const cues = {
    ...metronome.cues,
    ahead: (_s: unknown, fromS: number, toS: number) =>
      fromS < 0.05 && 0.05 <= toS
        ? [{ cue: 'tick' as const, atS: 0.05, key: 'count-in' }]
        : [],
  };
  const scene = () => [slowStart(r, 2000)];
  const run = r.host.start(game([], { clock: 'audio', cues, scene }), O);
  await settled(run);
  const [countIn] = r.context.started;
  const lateS = (countIn?.startAt ?? 0) - r.context.currentTime;
  assert.equal(Math.abs(lateS - 0.05) < 0.001, true);
});

void test("the window losing focus pauses a run by default and changes nothing for a game whose GameDef.blur is 'play-on'", async () => {
  const kinds: string[] = [];
  for (const blur of [undefined, 'play-on'] as const) {
    const r = await unlocked();
    const def = blur === undefined ? game() : game([], { blur });
    const run = r.host.start(def, O);
    await settled(run);
    r.platform.emit('blur');
    r.platform.frame();
    kinds.push(run.status.get().kind);
    run.dispose();
  }
  assert.deepEqual(kinds, ['paused', 'running']);
});
