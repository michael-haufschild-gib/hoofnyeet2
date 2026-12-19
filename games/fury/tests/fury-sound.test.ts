import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type AheadCue,
  AudioEngine,
  createAudioClock,
  CUE_LOOKAHEAD_S,
  planCue,
  type VoicePlan,
} from '../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
  hashSeed,
  stream,
} from '../../../packages/core/src/index';
import type { CuePlayer } from '../../../packages/host/src/index';
import {
  type FakeAudioOptions,
  FakeAudioContext,
  FakeFrames,
  FakeHaptics,
} from '../../../packages/testkit/src/index';
import { FuryAudio } from '../src/audio/audio';
import { FURY_CUES, type FuryCue, ponyCue } from '../src/audio/cues';
import { FURY_SOUNDS } from '../src/audio/ids';
import type { SpecialId } from '../src/sim/types/special';
import { FuryCues } from '../src/audio/player';
import { PONY_MOVES } from '../src/rigs/pony-moves';
import { type FuryAction, furySim } from '../src/sim/def';
import type { FuryEvent, FuryState } from '../src/sim/types/types';

/** Every sound a rule of FURY_CUES can play. */
function soundsOf(): Set<string> {
  const rules = [
    ...Object.values(FURY_CUES.named),
    ...Object.values(FURY_CUES.on),
  ];
  const sounds = new Set<string>();
  for (const rule of rules)
    if (typeof rule.sound === 'string') sounds.add(rule.sound);
  return sounds;
}

/**
 * Fury's sound on a page whose context is made with `o`, 'kick' decoded,
 * and the views' cue player over it: each named cue planned as the host's
 * CuePlanner.named plans it (now, from a stream keyed by its key) and
 * played on the engine.
 */
async function page(o: Partial<FakeAudioOptions> = {}) {
  const frames = new FakeFrames(1000);
  const context = new FakeAudioContext({ page: frames, ...o });
  const engine = new AudioEngine({
    createContext: () => context,
    budget: createBudget(DEVICE_BUDGETS.desktop),
    voices: { music: 2, sfx: 16, ui: 4 },
  });
  const haptics = new FakeHaptics();
  const audio = new FuryAudio(engine, { frames, haptics });
  await engine.sounds.decode('kick', new Uint8Array(4800), {
    group: 'fury:effects',
    use: 'effect',
  });
  const s = furySim.create({ seed: 11 }, []);
  const player: CuePlayer = {
    play(cue, key) {
      const rule = FURY_CUES.named[cueOf(cue)];
      const rng = stream(11, `cue:${cue}`, hashSeed(key));
      const plan = planCue(rule, undefined, s, { cue, key, whenS: 0 }, rng);
      if (plan !== null) engine.play(plan);
    },
  };
  const cues = new FuryCues(player, audio);
  return { frames, context, engine, audio, haptics, cues };
}

function isCue(name: string): name is FuryCue {
  return Object.hasOwn(FURY_CUES.named, name);
}

function cueOf(name: string): FuryCue {
  if (isCue(name)) return name;
  throw new RangeError(`no named cue ${name}`);
}

void test('all 220 rules of FURY_CUES play a sound from the effects catalogue', () => {
  assert.equal(FURY_CUES.named['both-barrels'].sound, 'upgrade');
  assert.equal(FURY_CUES.named['kill-rupture'].sound, 'blood-bag');
  assert.equal(FURY_CUES.named['kill-bouquet'].sound, 'bouquet-chomp');
  const loaded = new Set<string>(FURY_SOUNDS);
  const played = soundsOf();
  assert.equal(
    Object.keys(FURY_CUES.named).length + Object.keys(FURY_CUES.on).length,
    220,
  );
  assert.deepEqual(
    [...played].filter((sound) => !loaded.has(sound)),
    [],
  );
});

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

void test('a kick that kills the grunt after its arrival tick was scheduled, before the beat, stops the tick before it sounds', async () => {
  const p = await page({ autoplay: 'allowed' });
  await p.context.settle();
  await p.engine.sounds.decode('ui-click', new Uint8Array(4800), {
    group: 'fury:effects',
    use: 'effect',
  });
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

void test('cues played while the device is locked and its context refuses a resume (WebKit) ask the context for nothing and reject nothing unhandled; one refused unlock records why, and the next gesture starts the device for the next cue', async () => {
  const unhandled: unknown[] = [];
  const note = (reason: unknown) => unhandled.push(reason);
  process.on('unhandledRejection', note);
  const p = await page({ refusal: 'reject' });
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
  const { engine, cues, context, audio } = await page({ autoplay: 'allowed' });
  const track = new Uint8Array(9600);
  t.mock.method(globalThis, 'fetch', async () => new Response(track));
  await audio.load(['candy']);
  assert.equal(engine.sounds.buffer('candy')?.length, 9600);
  await engine.device.suspend();
  await engine.device.resume();
  cues.play('kick-perfect');
  assert.equal(context.started.length, 1);
  await engine.dispose();
  assert.equal(engine.sounds.buffer('kick'), null);
  assert.equal(engine.sounds.buffer('candy'), null);
});

void test('a cue with a buzz pulses the phone while effects are on and not once the player mutes them; a cue without one never does', async () => {
  const p = await page({ autoplay: 'allowed' });
  p.audio.setMix({ music: true, effects: true });
  p.cues.play('hurt');
  p.cues.play('kick-perfect');
  p.cues.play('whiff');
  p.cues.play('seat-impact');
  p.audio.setMix({ music: true, effects: false });
  p.cues.play('hurt');
  p.cues.play('seat-impact');
  assert.deepEqual(p.haptics.pulses, [[70, 40, 90], 14, 48]);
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
