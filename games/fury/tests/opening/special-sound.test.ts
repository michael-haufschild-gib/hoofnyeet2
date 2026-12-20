import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { readFileSync } from 'node:fs';
import { BUS_LEVELS, planCue } from '../../../../packages/audio/src/index';
import { stream } from '../../../../packages/core/src/index';
import {
  FakeGainNode,
  FakeLifecycle,
  type FakeBufferSource,
} from '../../../../packages/testkit/src/index';
import { FURY_CUES, SPECIAL_RECORDING } from '../../src/audio/cues';
import {
  GUARD_TICKS,
  SPECIAL_TICKS,
  specialReach,
} from '../../src/sim/combat/special';
import { STEP } from '../../src/sim/tuning';
import {
  SPECIAL_DEBUT,
  SPECIAL_POOL,
  type SpecialId,
} from '../../src/sim/types/special';
import { Company } from '../../src/view/encores/company';
import { Litter } from '../../src/view/arena/litter';
import { costumePath } from '../../src/view/players/program';
import type { Show } from '../../src/view/show';
import { standsLayout } from '../controls/stand-fixture';
import { theatre } from '../support/theatre';
import {
  SPECIAL_STEPS,
  releaseSpecial,
  chargedWave,
  marchingSheep,
  playButtons,
} from '../combat/entrants';
import { furySoundPage } from '../support/sound-page';

const manifest: { artifacts: { id: string; duration: number }[] } = JSON.parse(
  readFileSync(
    new URL('../../../../public/audio/manifest.json', import.meta.url),
    'utf8',
  ),
);
const lengths = new Map(
  manifest.artifacts.map(({ id, duration }) => [
    '/audio/' + id + '.mp3',
    duration,
  ]),
);

async function booth(t: TestContext, id: SpecialId) {
  const p = await furySoundPage(t, { autoplay: 'allowed' });
  t.after(() => p.engine.dispose());
  const { audio, context, frames } = p;
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const seconds = lengths.get(url);
    if (!seconds) throw new Error('Unknown recording ' + url);
    return new Response(
      new Uint8Array(Math.round(seconds * context.sampleRate)),
    );
  });
  await audio.load([
    SPECIAL_RECORDING[id],
    'farm',
    'barn-burner',
    'lose',
    'hay-bubble',
  ]);
  assert.deepEqual([...audio.failures], []);
  const advance = (ms: number) => {
    frames.frame(frames.ms + ms);
    context.finish();
  };
  audio.music.cue('farm', 1, 0);
  advance(500);
  return { ...p, advance };
}

type Desk = Awaited<ReturnType<typeof booth>>;

function play(p: Desk, id: SpecialId) {
  const index = SPECIAL_POOL.indexOf(id);
  const uses = index < 3 ? index : (SPECIAL_DEBUT[index] ?? 0);
  const s = chargedWave(uses, id === 'orbital' ? uses : undefined);
  // Inside the shortest first-tick reach, so each take is paid even if paused immediately.
  marchingSheep(s, -0.1, -1);
  marchingSheep(s, 9, 1);
  const events = releaseSpecial(s);
  const i = events.findIndex(
    (ev) => ev.type === 'special' && ev.stage === 'fire',
  );
  const ev = events[i];
  assert.ok(ev?.type === 'special' && ev.stage === 'fire');
  assert.equal(ev.id, id);
  assert.equal(s.tally.lastSpecial?.uses, uses + 1);
  p.cues.at(s.step, s);
  const rule = FURY_CUES.on.special;
  if (!rule) throw new Error('Missing special rule');
  const place = {
    cue: 'special',
    key: 'special:' + s.step + ':' + i,
    whenS: p.context.currentTime,
  };
  const plan = planCue(
    rule,
    ev,
    s,
    place,
    stream(s.seed, 'cue:special', s.step, i),
  );
  if (!plan) throw new Error('Silent ' + id);
  assert.equal(p.engine.play(plan), 'started');
  const source = p.context.started.at(-1);
  if (!source) throw new Error('Missing ' + id);
  assert.equal(source.buffer, p.engine.sounds.buffer(SPECIAL_RECORDING[id]));
  assert.equal(source.loop, false);
  return { source, s };
}

function gain(source: FakeBufferSource) {
  const node = source.outputs[0];
  assert.ok(node instanceof FakeGainNode);
  return node.gain;
}

function released(source: FakeBufferSource, now: number, level = 0.85) {
  const at = now + 256 / source.context.sampleRate;
  const fade = gain(source).events.slice(-2);
  assert.deepEqual(
    fade.map((e) => [e.type, e.time, e.value]),
    [
      ['linear', at, level],
      ['linear', at + 0.005, 0],
    ],
  );
  assert.equal(source.stopAt, at + 0.005);
}

function kick(p: Desk) {
  const before = p.context.started.length;
  p.cues.play('kick-perfect');
  const hit = p.context.started[before];
  if (!hit) throw new Error('Missing kick');
  assert.equal(hit.buffer, p.engine.sounds.buffer('kick'));
  assert.equal(gain(hit).value, 1);
  const bus = hit.outputs[0]?.outputs[0];
  assert.ok(bus instanceof FakeGainNode);
  assert.equal(bus.gain.value, BUS_LEVELS.sfx);
}

for (const id of SPECIAL_POOL) {
  void test(`a paid ${id} leaves one music loop after the last guard tick and the next kick plays after Again`, async (t) => {
    const p = await booth(t, id);
    const { context, engine, audio, advance } = p;
    const { source, s } = play(p, id);
    const steps = SPECIAL_TICKS[id] + GUARD_TICKS;
    for (let i = 0; i < steps; i++) playButtons(s);
    advance(steps * STEP * 1000);
    assert.equal(s.meter.special, undefined);
    assert.equal(s.meter.guard, undefined);
    assert.equal(source.stopAt, null);
    assert.equal(source.ended, true);
    assert.deepEqual(source.outputs, []);
    assert.deepEqual(
      context.live().map((v) => v.loop),
      [true],
    );
    kick(p);
    while (s.phase !== 'dead' && s.step < 5000) playButtons(s);
    assert.equal(s.phase, 'dead');
    advance((s.step - steps - 1) * STEP * 1000);
    p.cues.at(s.step, s);
    engine.cancel();
    p.cues.play('death');
    assert.equal(context.started.at(-1)?.buffer, engine.sounds.buffer('lose'));
    engine.stop();
    audio.music.restart();
    audio.music.cue('farm', 1, 3.3);
    audio.music.begin();
    advance(3600);
    assert.deepEqual(
      context.live().map((v) => v.loop),
      [true],
    );
    const fresh = play(p, id);
    assert.notEqual(fresh.source, source);
    kick(p);
    assert.deepEqual(
      context.live().map((v) => v.loop),
      [true, false, false],
    );
  });

  void test(`pausing a live ${id} programs its release before Flee leaves only the title`, async (t) => {
    const p = await booth(t, id);
    const { context, engine, audio, advance } = p;
    const { source } = play(p, id);
    advance(90);
    const now = context.currentTime;
    const suspended = engine.device.suspend();
    context.gesture(() => audio.menu.press());
    released(source, now);
    await suspended;
    await context.settle();
    engine.stop();
    const leave = audio.menu.open(new FakeLifecycle());
    released(source, now);
    advance(650);
    assert.equal(source.ended, true);
    assert.deepEqual(source.outputs, []);
    assert.equal(context.live().length, 1);
    assert.equal(context.live()[0]?.loop, true);
    assert.equal(
      context.live()[0]?.buffer,
      engine.sounds.buffer('barn-burner'),
    );
    leave();
  });
}

void test('the bathtub duck plays all three drops, releases its explosion at knockout and leaves the next fight audible', async (t) => {
  const p = await booth(t, 'napalm');
  const { audio, engine, cues, context, advance } = p;
  await audio.load(['chilli-bombs', 'explosion', 'candy']);
  const art = theatre(t);
  await art.load(costumePath('napalm'));
  const layer = new Litter().view;
  t.after(() => layer.destroy({ children: true, context: true }));
  const company = new Company(layer, art);
  const stage = { layout: standsLayout(390, 844), shake() {} };
  const show = { stage, cues } as unknown as Show;
  const { s } = play(p, 'napalm');
  const move = s.meter.special;
  if (!move) throw new Error('Missing flight');
  const drops = [];
  for (let tick = 0; tick < SPECIAL_TICKS.napalm; tick++) {
    const before = context.started.length;
    const fraction = tick / SPECIAL_TICKS.napalm;
    cues.at(s.step, s);
    company.pose(show, move, fraction, specialReach('napalm', fraction), 0, 0);
    if (context.started.length > before) drops.push(tick);
    playButtons(s);
    advance(STEP * 1000);
  }
  assert.deepEqual(drops, [30, 75, 117]);
  assert.equal(s.meter.special, undefined);
  const impacts = context.started.slice(2);
  const clips = ['chilli-bombs', 'explosion', 'explosion'];
  assert.equal(impacts.length, clips.length);
  clips.forEach((name, i) =>
    assert.equal(impacts[i]?.buffer, engine.sounds.buffer(name)),
  );
  assert.equal(
    impacts.some((v) => v.loop),
    false,
  );
  const last = impacts.at(-1);
  if (!last) throw new Error('Missing last blast');
  company.clear();
  s.phase = 'clear';
  s.since = s.time;
  cues.at(s.step, s);
  audio.music.cue(null, 1, s.time);
  released(last, context.currentTime, 0.53);
  advance(600);
  assert.deepEqual(context.live(), []);
  assert.deepEqual(last.outputs, []);
  s.phase = 'wave';
  cues.at(s.step + 1, s);
  audio.music.cue('candy', 1, 0);
  kick(p);
  assert.deepEqual(
    context.live().map((v) => v.loop),
    [true, false],
  );
});

for (const [level, cost] of SPECIAL_STEPS) {
  void test(`level ${level} calls out SPECIAL once on kick ${cost} only if Buttercup survives the opposing contact`, () => {
    const rule = FURY_CUES.on.special;
    if (!rule) assert.fail('Missing special rule');
    for (const [hits, lethal] of [
      [cost - 1, false],
      [cost, false],
      [cost, true],
      [cost + 1, false],
    ] as const) {
      const s = chargedWave();
      s.stop = level - 1;
      s.tally.forfeitedAt = s.tally.hits;
      s.tally.hits += hits - 1;
      s.pony.hearts = 1;
      marchingSheep(s, STEP, -1);
      if (lethal) marchingSheep(s, -0.38, 1);
      marchingSheep(s, 3, 1);
      const events = playButtons(s, 'L');
      assert.equal(s.phase, lethal ? 'dead' : 'wave');
      const ready = events.filter(
        (e) => e.type === 'special' && e.stage === 'ready',
      );
      assert.equal(ready.length, hits === cost ? 1 : 0);
      if (hits !== cost) continue;
      const event = ready[0];
      if (event?.type !== 'special') assert.fail('Missing SPECIAL cue');
      const at = { cue: 'special', key: 'special:1', whenS: s.time };
      assert.equal(
        planCue(rule, event, s, at, stream(s.seed, 'cue:special', s.step))
          ?.sound,
        lethal ? undefined : 'saddle-up',
      );
    }
  });
}
