import assert from 'node:assert/strict';
import test from 'node:test';
import { planCue } from '../../../../packages/audio/src/index';
import { stream } from '../../../../packages/core/src/index';
import { FakeGainNode } from '../../../../packages/testkit/src/index';
import { FURY_CUES } from '../../src/audio/cues';
import { FuryCues } from '../../src/audio/player';
import { bossTrack, lapRate } from '../../src/sim/chart/music';
import { rampage, startRampage } from '../../src/sim/combat/slay';
import { furySim } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { RAMPAGE_TIME } from '../../src/sim/tuning';
import { GADGETS, PERK_IDS } from '../../src/sim/types/perk-ids';
import { PonyMoves } from '../../src/view/pony/moves';
import { bossBout } from '../combat/late-cast';
import { compiledPony } from '../rigs/compiled-pony';
import { playFury } from '../support/fury-bot';
import { scoreDesk } from './score-fixture';

void test('winning keeps the victory stomp without looping hooves on the prize, in flight or through a carried Rampage', async () => {
  const { audio, engine } = await scoreDesk('farm');
  const seed = 11;
  const initial = createFury({ seed }).checkpoint;
  for (const [stop, wait, perks] of [
    [0, 0, []],
    [1, 480, ['disco']],
    [2, 120, ['disco', 'honey']],
    [55, 0, [...PERK_IDS, ...GADGETS, ...GADGETS]],
  ] as const) {
    const s = createFury({
      seed,
      resume: { ...initial, stop, perks: [...perks], rage: stop ? 0.36 : 0 },
    });
    playFury(s, (now) => now.phase === 'clear');
    assert.deepEqual([s.phase, s.time], ['clear', s.since]);
    const heard: string[] = [];
    const cues = new FuryCues({ play: (cue) => heard.push(cue) }, audio);
    const moves = new PonyMoves(compiledPony());
    const markers = new Set<string>();
    let browsing = 0;
    let waiting = 0;
    const end = s.step + 1800 + wait;
    while (s.step < end) {
      cues.at(s.step, s);
      moves.update(s, null);
      for (const event of moves.events) markers.add(s.phase + ':' + event.name);
      cues.pony(s, moves.events);
      const wake = s.phase === 'wave' && s.meter.opening === 'remaining';
      if (s.phase === 'wave' && !rampage(s) && !wake) break;
      const pick = s.phase === 'pick' && browsing++ === wait;
      const kick = wake && ++waiting === 22;
      furySim.step(s, pick ? [{ pick: 0 }] : kick ? ['R'] : [], []);
    }
    assert.equal(s.phase, 'wave');
    assert.equal(waiting, stop === 2 ? 22 : 0);
    assert.equal(browsing, stop === 55 ? 0 : wait + 1);
    assert.equal(markers.has('travel:footfall'), true);
    assert.equal(markers.has('pick:snort'), wait > 0);
    assert.equal(markers.has('wave:snort'), stop === 2);
    assert.deepEqual(heard, ['pony-stomp']);
    startRampage(s, RAMPAGE_TIME);
    for (let tick = 0; tick < 60; tick++) {
      furySim.step(s, [], []);
      cues.at(s.step, s);
      moves.update(s, null);
      cues.pony(s, moves.events);
    }
    assert.deepEqual(heard, ['pony-stomp', 'pony-paw', 'pony-snort']);
  }
  await engine.dispose();
});

async function ceremony(stop: number) {
  const { s } = bossBout(stop, 11, 3333);
  const track = bossTrack(stop);
  const desk = await scoreDesk(track, { outputLatency: 0.14 });
  const { audio, engine, music, frames } = desk;
  music.cue(track, lapRate(stop), 0);
  const cues = new FuryCues({ play: (cue) => assert.fail(cue) }, audio);
  const played = playFury(s, (state) => state.phase === 'clear');
  assert.equal(s.phase, 'clear');
  frames.frame(frames.ms + 2000);
  cues.at(s.step, s);
  for (const e of played) {
    if (e.type === 'music') music.cue(e.track, e.rate, e.zero);
  }
  const fanfare = () => {
    const key = 'clear:' + s.step;
    const plan = planCue(
      FURY_CUES.named.clear,
      undefined,
      s,
      { cue: 'clear', key, whenS: 0 },
      stream(11, key, 0),
    );
    if (!plan) assert.fail('No win recording');
    assert.equal(plan.sound, 'win');
    assert.equal(plan.bus, 'music');
    return engine.play(plan);
  };
  return { ...desk, fanfare };
}

void test('the win takes the music channel once at normal speed on the first boss and every solar finale', async () => {
  for (const stop of [0, 11, 23, 35]) {
    const { fanfare, frames, context, engine, music } = await ceremony(stop);
    const fight = context.started[0];
    assert.equal(fight?.stopAt, context.currentTime + 0.5);
    frames.frame(frames.ms + 500);
    context.finish();
    assert.equal(fanfare(), 'started');
    fanfare();
    const [win] = context.live();
    assert.equal(context.live().length, 1);
    assert.equal(win?.buffer, engine.sounds.buffer('win'));
    assert.equal(win?.loop, false);
    assert.equal(win?.playbackRate.value, 1);
    assert.equal(win?.startAt, context.currentTime);
    frames.frame(frames.ms + 4100);
    context.finish();
    music.follow(4.6);
    assert.deepEqual(context.live(), []);
    assert.equal(context.started.length, 2);
    await engine.dispose();
  }
});

void test('muting music tracks the single victory recording in silence while muting effects leaves it audible', async () => {
  const { fanfare, audio, context, engine } = await ceremony(13);
  audio.setMix({ music: false, effects: true });
  assert.equal(fanfare(), 'started');
  const bus = context.started.at(-1)?.outputs[0]?.outputs[0];
  if (!(bus instanceof FakeGainNode)) assert.fail('No output bus');
  assert.equal(bus.gain.value, 0);
  audio.setMix({ music: true, effects: false });
  assert.equal(bus.gain.value, 0.5);
  assert.equal(context.started.length, 2);
  await engine.dispose();
});

void test('a pause on the prize wipes the one-shot and resuming the clock does not restart the fanfare or the boss', async () => {
  const { fanfare, frames, context, engine, music } = await ceremony(20);
  assert.equal(fanfare(), 'started');
  const recorded = context.started.at(-1);
  music.hold();
  assert.equal(
    recorded?.stopAt,
    context.currentTime + 256 / context.sampleRate + 0.005,
  );
  frames.frame(frames.ms + 5000);
  context.finish();
  music.follow(2);
  assert.equal(context.started.length, 2);
  assert.deepEqual(context.live(), []);
  await engine.dispose();
});
