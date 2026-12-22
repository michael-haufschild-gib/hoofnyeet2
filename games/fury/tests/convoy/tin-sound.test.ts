import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { levelSounds } from '../../src/audio/stream';
import { STEP } from '../../src/sim/tuning';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { directCombat } from '../../src/view/director';
import type { Show } from '../../src/view/show';
import { playButtons, marchingSheep } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { stageWave } from '../combat/venue-run';
import { furySoundPage } from '../support/sound-page';

async function microphone(t: TestContext, s: FuryState) {
  const { audio, engine, context, frames, cues } = await furySoundPage(t, {
    autoplay: 'allowed',
  });
  t.after(() => engine.dispose());
  assert.ok(levelSounds(s).includes('tooth-plink'));
  await audio.load(['rebound', 'plush-swing']);
  await engine.sounds.decode(
    'tooth-plink',
    new Uint8Array(context.sampleRate * 0.6),
    {
      group: 'tin',
      use: 'effect',
    },
  );
  const noop = () => {};
  const show = {
    cues,
    clanged: -1,
    pads: { press: noop },
    popups: { show: noop },
    stage: { layout: { cx: 195, zoom: 0.65, ground: 600 }, zoomPunch: noop },
    cast: {
      contact: noop,
      blows: { expect: noop },
      where: () => ({ x: 90, y: 0, h: 70 }),
    },
    pony: { kick: noop, burst: noop },
  } as unknown as Show;
  return (events: FuryEvent[]) => {
    frames.frame(1000 + s.step * STEP * 1000);
    context.finish();
    const before = context.started.length;
    cues.at(s.step, s);
    for (const ev of events)
      if (ev.type === 'kick' || ev.type === 'clang')
        directCombat(show, s, ev, events);
    return context.started.slice(before).map((v) => {
      assert.equal(v.startAt, context.currentTime);
      assert.equal(v.loop, false);
      return ['kick', 'rebound', 'tooth-plink', 'plush-swing'].find(
        (clip) => engine.sounds.buffer(clip) === v.buffer,
      );
    });
  };
}

void test('a tin parry rings once beside a credited kick and leaves the follow-up audible', async (t) => {
  const s = stageWave(37);
  const hear = await microphone(t, s);
  const tin = marchingSheep(s, 0.25, 1);
  tin.hard = true;
  marchingSheep(s, 0.25, -1);
  playButtons(s, 'R', 'L');
  while (s.step < 27) playButtons(s);
  assert.deepEqual(hear(playButtons(s, 'L', 'R')), ['kick', 'tooth-plink']);
  assert.equal(s.tally.hits, 1);
  while (s.step < 36) playButtons(s);
  assert.deepEqual(hear(playButtons(s, 'R')), ['kick']);
  assert.equal(s.tally.hits, 2);
});

void test('both braced helmets ring on the same tick before both perfect replies sound', async (t) => {
  const s = stageWave(37);
  const hear = await microphone(t, s);
  for (const side of [-1, 1] as const) marchingSheep(s, 0.25, side).hard = true;
  playButtons(s, 'L', 'R');
  while (s.step < 27) playButtons(s);
  assert.deepEqual(hear(playButtons(s, 'L', 'R')), [
    'tooth-plink',
    'tooth-plink',
  ]);
  assert.equal(s.tally.hits, 0);
  while (s.step < 36) playButtons(s);
  assert.deepEqual(hear(playButtons(s, 'L', 'R')), ['kick', 'kick']);
  assert.equal(s.tally.hits, 2);
});

void test('only the braced side rings when a helper excused the opposite swing', async (t) => {
  const s = stageWave(37);
  const hear = await microphone(t, s);
  marchingSheep(s, 0.25, -1).hard = true;
  playButtons(s, 'L');
  while (s.step < 27) playButtons(s);
  s.pony.excused[1] = s.time + 1;
  assert.deepEqual(hear(playButtons(s, 'L', 'R')), ['tooth-plink', 'kick']);
  assert.equal(s.tally.hits, 0);
});

for (const hz of [10, 12])
  void test(`the level 40 pair answers each parry at ${hz} Hz without the half-second crowd gate`, async (t) => {
    const { s } = bossBout(39, 1);
    const bosses = s.enemies.filter((e) => e.kind === 'boss').map((e) => e.uid);
    const answered = new Set<number>();
    const start = s.step;
    const hear = await microphone(t, s);
    const ticks: number[] = [];
    let i = 1;
    while (s.step < 900 && s.phase === 'boss') {
      const events =
        (s.step - start) % (120 / hz) === 0
          ? playButtons(s, i++ % 2 ? 'L' : 'R')
          : playButtons(s);
      const clips = hear(events);
      const direct = events.find(
        (ev) => ev.type === 'clang' && ev.side !== undefined,
      );
      if (direct?.type === 'clang') {
        ticks.push(s.step);
        if (bosses.includes(direct.uid)) answered.add(direct.uid);
      }
      assert.equal(
        clips.filter((x) => x === 'tooth-plink').length,
        direct ? 1 : 0,
      );
      if (direct) assert.equal(clips.includes('kick'), false);
    }
    assert.equal(answered.size, 2);
    assert.ok(ticks.length >= 6);
    assert.ok(ticks.some((tick, i) => tick - (ticks[i - 1] ?? 0) === 120 / hz));
  });
