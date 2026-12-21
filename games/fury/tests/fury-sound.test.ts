import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type AheadCue,
  createAudioClock,
  CUE_LOOKAHEAD_S,
  planCue,
  type VoicePlan,
} from '../../../packages/audio/src/index';
import { hashSeed, stream } from '../../../packages/core/src/index';
import { FakeGainNode } from '../../../packages/testkit/src/index';
import { FURY_CUES, type FuryCue, ponyCue } from '../src/audio/cues';
import { FURY_SOUNDS } from '../src/audio/ids';
import type { SpecialId } from '../src/sim/types/special';
import { furySoundPage } from './support/sound-page';
import { PONY_MOVES } from '../src/rigs/pony-moves';
import { type FuryAction, furySim } from '../src/sim/def';
import type { FuryEvent, FuryState } from '../src/sim/types/types';

void test('the ghost diva sings different takes for piano rain and the pile of corpses', () => {
  assert.equal(FURY_CUES.named['rain-diva'].sound, 'contralto');
  assert.equal(FURY_CUES.named['encore-diva'].sound, 'wobble');
});

void test('a somersault whistles on takeoff and explodes only on landing', () => {
  const s = furySim.create({ seed: 121 }, []);
  const rule = FURY_CUES.on.detonation;
  if (!rule) throw new Error('missing flight cue');
  const place = { cue: 'detonation', key: '331', whenS: 0 };
  const rng = stream(121, 'cue:detonation', 331);
  for (const stage of ['launch', 'land'] as const) {
    const shot: VoicePlan | null = planCue(
      rule,
      { type: 'detonation', stage },
      s,
      place,
      rng,
    );
    assert.equal(
      shot?.sound,
      stage === 'launch' ? 'drop-whistle' : 'atomic-arse',
    );
    assert.equal(shot?.priority, 3);
  }
});

void test('a bounce pays with an oink and only the two earned jackpots get a kiss or a clatter', () => {
  const s = furySim.create({ seed: 121 }, []);
  const { flip, jackpot } = FURY_CUES.on;
  if (!flip || !jackpot) throw new Error('missing prize cue');
  const hog = { type: 'flip', uid: 3, side: -1 } as const;
  const win = { type: 'jackpot', x: 0, y: 196, coins: 12 } as const;
  const place = { cue: 'flip', key: '3', whenS: 0 };
  const draw = stream(121, 'cue:flip', 3);
  assert.equal(planCue(flip, hog, s, place, draw)?.sound, 'boing');
  assert.equal(
    planCue(flip, { ...hog, coins: 3 }, s, place, draw)?.sound,
    'sow-re-mi',
  );
  assert.equal(
    planCue(jackpot, { ...win, prize: 'kiss' }, s, place, draw)?.sound,
    'smacker',
  );
  assert.equal(
    planCue(jackpot, { ...win, prize: 'strike' }, s, place, draw)?.sound,
    'bowl-movement',
  );
  assert.equal(FURY_CUES.named['kill-pinata'].sound, 'bankrupt');
  for (const id of [
    'sow-re-mi',
    'smacker',
    'bowl-movement',
    'bankrupt',
  ] as const)
    assert.equal(FURY_SOUNDS.includes(id), true, id);
});

void test('the bank chimes once, with each fired special playing its own recording instead', () => {
  const s = furySim.create({ seed: 10 }, []);
  const rule = FURY_CUES.on.special;
  if (!rule) throw new Error('missing special cue');
  const soundOf = (stage: 'ready' | 'fire', id: SpecialId) => {
    const place = { cue: 'special', key: '1', whenS: 0 };
    const event = { type: 'special', stage, id } as const;
    const plan = planCue(rule, event, s, place, stream(10, 'cue:special', 1));
    assert.equal(plan?.loop, undefined, id);
    return plan?.sound ?? null;
  };
  assert.equal(soundOf('ready', 'quake'), 'saddle-up');
  s.meter.special = { id: 'quake', atHit: 5, caught: [], startTick: 0 };
  assert.equal(soundOf('ready', 'quake'), null);
  assert.equal(soundOf('fire', 'quake'), 'assquake');
  assert.equal(soundOf('fire', 'dung'), 'dung-fu');
  assert.equal(soundOf('fire', 'copter'), 'meat-spin');
  assert.equal(soundOf('fire', 'trojan'), 'horse-in-a-horse');
  assert.equal(soundOf('fire', 'napalm'), 'duck-pilot');
  assert.equal(soundOf('fire', 'bovine'), 'cowchoir');
  assert.equal(soundOf('fire', 'runaway'), 'locomotive');
  assert.equal(soundOf('fire', 'gavel'), 'courthouse');
  assert.equal(soundOf('fire', 'cluck'), 'fowl-rage');
  assert.equal(soundOf('fire', 'orbital'), 'dish-dial');
  for (const id of ['assquake', 'dung-fu', 'meat-spin', 'saddle-up'] as const)
    assert.equal(FURY_SOUNDS.includes(id), true, id);
});

void test("each event the pony's moves raise names a cue of FURY_CUES, and a name the moves never raise names none", () => {
  const raised = Object.values(PONY_MOVES).flatMap((clip) =>
    (clip.events ?? []).map((event) => event.name),
  );
  assert.deepEqual(
    [...new Set(raised)].map((name) => [name, ponyCue(name)]),
    [
      ['footfall', 'pony-footfall'],
      ['stumble', 'pony-stumble'],
      ['paw', 'pony-paw'],
      ['snort', 'pony-snort'],
      ['rear', 'pony-rear'],
      ['stomp', 'pony-stomp'],
      ['pant', 'pony-pant'],
      ['stamp', 'pony-stamp'],
    ],
  );
  assert.equal(ponyCue('wink'), null);
});

/** Seed 11 stepped with no input until the first attacker is due on the strike point within the lookahead, its arrival planned as the host plans ahead cues. */
function arrivalDue() {
  const out: FuryEvent[] = [];
  const s: FuryState = furySim.create({ seed: 11 }, out);
  let due: readonly AheadCue<FuryCue>[] = [];
  while (due.length === 0) {
    furySim.step(s, [], out);
    due = FURY_CUES.ahead?.(s, s.time, s.time + CUE_LOOKAHEAD_S) ?? [];
  }
  return { s, out, due };
}

void test('the first grunt of seed 11 is due on the strike point at its beat, 4.467 s, keyed by its uid and that time, 0.1 s before it gets there', () => {
  const { s, due } = arrivalDue();
  assert.deepEqual(due, [
    { cue: 'arrival', atS: s.enemies[0]?.at, key: 'arrival:1:4467' },
  ]);
  assert.equal(Math.abs(s.time - (4.467 - CUE_LOOKAHEAD_S)) < 1 / 120, true);
});

void test('the death cue leaves two frozen marchers inside the lookahead without replaying their footfalls', () => {
  const seed = 2641;
  const checkpoint = furySim.create({ seed }, []).checkpoint;
  const events: FuryEvent[] = [];
  const s = furySim.create(
    { seed, resume: { ...checkpoint, stop: 9 } },
    events,
  );
  for (let t = 0; t < 596; t++) {
    events.length = 0;
    furySim.step(s, [], events);
  }
  assert.deepEqual(
    events.map((e) => e.type),
    ['hurt', 'dead', 'phase'],
  );
  const frozen = s.time;
  const end = frozen + CUE_LOOKAHEAD_S;
  const arrivals = s.enemies.filter(
    (e) => e.path.type === 'march' && e.at > frozen && e.at <= end,
  );
  assert.deepEqual(
    arrivals.map((e) => e.uid),
    [20, 24],
  );
  // The host cancels ahead cues on death but keeps ticking the end scene.
  furySim.step(s, [], []);
  assert.equal(s.time, frozen);
  assert.deepEqual(FURY_CUES.ahead?.(s, frozen, end), []);
  assert.deepEqual(FURY_CUES.ahead?.(s, end, frozen + 1), []);
});

void test('a kick that kills the grunt after its arrival tick was scheduled, before the beat, stops the tick before it sounds', async (t) => {
  const p = await furySoundPage(t, { autoplay: 'allowed' });
  await p.context.settle();
  await p.audio.load(['gumboot']);
  const host = createAudioClock(p.engine.device, p.frames);
  host.rebase(0);
  const { s, out, due } = arrivalDue();
  p.frames.frame(p.frames.ms + s.time * 1000);
  const plans = (cues: readonly AheadCue<FuryCue>[]): VoicePlan[] =>
    cues.flatMap((cue) => {
      const rng = stream(11, `cue:${cue.cue}`, hashSeed(cue.key));
      const at = { cue: cue.cue, key: cue.key, whenS: host.device(cue.atS) };
      const plan = planCue(FURY_CUES.named[cue.cue], undefined, s, at, rng);
      return plan === null ? [] : [plan];
    });
  p.engine.ahead(plans(due));
  const [tick] = p.context.started;
  assert.equal(
    Math.abs((tick?.startAt ?? 0) - host.device(4.467)) < 0.001,
    true,
  );
  const side: FuryAction = (s.enemies[0]?.side ?? 1) < 0 ? 'L' : 'R';
  furySim.step(s, [side], out);
  p.frames.frame(p.frames.ms + 1000 / 120);
  assert.equal(
    out.some((ev) => ev.type === 'kill' && ev.uid === 1),
    true,
  );
  p.engine.ahead(plans(FURY_CUES.ahead?.(s, s.time, s.time + 0.1) ?? []));
  assert.equal((tick?.stopAt ?? 1e9) < (tick?.startAt ?? 0), true);
});

void test('cues played while the device is locked and its context refuses a resume (WebKit) ask the context for nothing and reject nothing unhandled; one refused unlock records why, and the next gesture starts the device for the next cue', async (t) => {
  const unhandled: unknown[] = [];
  const note = (reason: unknown) => unhandled.push(reason);
  process.on('unhandledRejection', note);
  const p = await furySoundPage(t, { refusal: 'reject' });
  for (let i = 0; i < 50; i += 1) p.cues.play('kick-good');
  p.engine.device.unlock('pointerdown');
  await p.context.settle();
  for (let i = 0; i < 50; i += 1) p.cues.play('kick-good');
  await p.context.settle();
  assert.deepEqual(
    [p.context.resumeCalls, p.engine.device.state, p.context.started.length],
    [1, 'locked', 0],
  );
  assert.equal(p.engine.device.failure?.startsWith('pointerdown'), true);
  p.context.gesture(() => p.engine.device.unlock('pointerup'));
  await p.context.settle();
  p.cues.play('kick-good');
  process.off('unhandledRejection', note);
  assert.deepEqual(
    [p.context.resumeCalls, p.engine.device.state, p.context.started.length],
    [2, 'running', 1],
  );
  assert.deepEqual(unhandled, []);
});

void test('the page keeps its kick across a device pause and releases the field loop and effects on close', async (t) => {
  const { engine, cues, context, audio } = await furySoundPage(t, {
    autoplay: 'allowed',
  });
  await audio.load(['candy']);
  assert.equal(engine.sounds.buffer('candy')?.length, 9600);
  await engine.device.suspend();
  await engine.device.resume();
  cues.play('kick-perfect');
  assert.equal(context.started.length, 1);
  await engine.dispose();
  assert.equal(engine.sounds.buffer('kick'), null);
  assert.equal(engine.sounds.buffer('candy'), null);
  assert.equal(audio.files.cpuBytesOf('audio'), 0);
});

void test('a flurry of kicks stays silent in the hand and a new wound still taps once when sound is muted', async (t) => {
  const p = await furySoundPage(t, { autoplay: 'allowed' });
  p.audio.setMix({ music: true, effects: true });
  p.cues.play('hurt');
  p.frames.ms += 3300;
  p.cues.play('kick-perfect');
  p.cues.play('whiff');
  p.cues.play('seat-impact');
  p.cues.play('kick-good');
  p.cues.play('parry');
  p.cues.play('super-wood');
  assert.deepEqual(p.haptics.pulses, [18]);
  p.audio.setMix({ music: true, effects: false });
  p.cues.play('hurt');
  p.cues.play('seat-impact');
  assert.deepEqual(p.haptics.pulses, [18, 18]);
});

void test('the four new arrivals tick on their real beat and a discharged spring does not oink like a pig', () => {
  const { s, due } = arrivalDue();
  const first = s.enemies[0];
  if (!first) throw new Error('missing first arrival');
  for (const kind of ['bearer', 'tandem', 'bellows', 'spring'] as const) {
    first.kind = kind;
    assert.deepEqual(
      FURY_CUES.ahead?.(s, s.time, s.time + CUE_LOOKAHEAD_S),
      due,
    );
  }
  first.kind = 'pinata';
  first.actor = 'velvetHat';
  const { stage, flip } = FURY_CUES.on;
  if (!stage || !flip) throw new Error('missing spring cue');
  const pin = { uid: first.uid, side: first.side };
  const at = { cue: 'spring', key: '4', whenS: 0 };
  const rng = stream(3, 'spring', 4);
  const sound = planCue(flip, { ...pin, type: 'flip', coins: 3 }, s, at, rng);
  assert.equal(sound, null);
  const acts = [
    'lift',
    'gust',
    'shove',
    'spring',
    'press',
    'yank',
    'carry',
    'pop',
  ] as const;
  const sounds = acts.map(
    (action) =>
      planCue(
        stage,
        { ...pin, type: 'stage', action, source: 1, x: 200, y: 140 },
        s,
        at,
        rng,
      )?.sound,
  );
  assert.deepEqual(sounds, [
    'up-yours',
    'air-biscuit',
    'air-biscuit',
    'snaps',
    'overbite',
    'pull-out',
    'woodbreak',
    'bone-pop',
  ]);
  for (const sound of sounds)
    assert.equal(
      FURY_SOUNDS.find((id) => id === sound),
      sound,
    );
});

void test('music-only keeps a silent Riverdance and nuke off the score and lets the next audible hit dip it', async (t) => {
  const { audio, context, engine, frames, cues } = await furySoundPage(t, {
    autoplay: 'allowed',
  });
  t.after(() => engine.dispose());
  await audio.load(['candy', 'gallop', 'explosion', 'boneclatter']);
  audio.setMix({ music: true, effects: false });
  audio.music.cue('candy', 1, 0);
  const score = context.started[0]?.outputs[0]?.outputs[0];
  if (!(score instanceof FakeGainNode)) assert.fail('Missing score bus');
  const duck = score.outputs[0];
  if (!(duck instanceof FakeGainNode)) assert.fail('Missing score duck');
  frames.frame(1100);
  cues.play('riverdance-gallop');
  frames.frame(1150);
  cues.play('nuke-boom');
  assert.equal(context.started[2]?.buffer, engine.sounds.buffer('explosion'));
  assert.deepEqual([score.gain.value, duck.gain.events], [0.5, []]);
  frames.frame(1170);
  audio.setMix({ music: true, effects: true });
  cues.play('hurt');
  assert.deepEqual(duck.gain.events, [
    { type: 'target', value: 0.4, time: 0.17, timeConstant: 0.02 },
    { type: 'target', value: 1, time: 0.17 + 0.18, timeConstant: 0.14 },
  ]);
});
