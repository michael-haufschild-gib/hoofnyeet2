import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { planCue } from '../../../../packages/audio/src/index';
import { stream } from '../../../../packages/core/src/index';
import { FURY_CUES } from '../../src/audio/cues';
import { STEP } from '../../src/sim/tuning';
import type { FuryState } from '../../src/sim/types/types';
import { directCombat } from '../../src/view/director';
import { COUNTER_FLIGHT } from '../../src/view/headliners/counter';
import type { Show } from '../../src/view/show';
import { playButtons } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { sparringRing } from '../headliners/rehearsal';
import { furySoundPage } from '../support/sound-page';

function waitFor(s: FuryState, tick: number) {
  while (s.step < tick) playButtons(s);
  assert.equal(s.phase, 'boss');
}

function firstVolley(first?: number) {
  const { s, host } = bossBout(29);
  const egg = bossLaunch(s, host);
  if (first) {
    let tick = first;
    for (const tap of ['R', 'R', 'P', 'sDown'] as const) {
      waitFor(s, tick - 1);
      playButtons(s, tap);
      tick += 20;
    }
    waitFor(s, first + 67);
    playButtons(s, 'sUp');
    assert.equal(s.meter.special?.footwork?.code, 'LLRR.RR');
  }
  waitFor(s, 368);
  return { s, host, egg };
}

async function hear(t: TestContext, s: FuryState) {
  const ring = sparringRing(t, 290);
  const { cast, pony, extras, lane } = ring;
  const { audio, engine, frames, context, cues } = await furySoundPage(t, {
    autoplay: 'allowed',
  });
  t.after(() => engine.dispose());
  await audio.load(['splat', 'rebound']);
  const noop = () => {};
  const show = {
    ...ring,
    cues,
    roll: () => 0.5,
    kills: 0,
    pads: { splash: noop, press: noop },
    arena: { crowd: { cheer: noop } },
    stage: {
      zoomPunch: noop,
      layout: { span: 290, zoom: 0.55, cx: 160, ground: 390 },
    },
    popups: { show: noop, award: noop },
  } as unknown as Show;
  const notes = () =>
    context.started.map((v) =>
      ['kick', 'splat', 'rebound'].find(
        (id) => engine.sounds.buffer(id) === v.buffer,
      ),
    );
  const take = (button?: 'S' | 'R') => {
    cast.update(s, s.time, 0, 290);
    const events = button ? playButtons(s, button) : playButtons(s);
    frames.frame(1000 + s.step * STEP * 1000);
    context.finish();
    cues.at(s.step, s);
    for (const ev of events) {
      if (ev.type === 'hit') cast.contact(pony, s, ev);
      if (ev.type === 'kick' || ev.type === 'bonk' || ev.type === 'kill')
        directCombat(show, s, ev, events);
    }
    const rule = FURY_CUES.on.bonk;
    if (!rule) throw new Error('No guard cue');
    const guards = [];
    for (const ev of events) {
      if (ev.type !== 'bonk') continue;
      guards.push(ev.guarded);
      const at = {
        cue: 'bonk',
        key: 'block:' + s.step + ':' + ev.uid,
        whenS: 0,
      };
      const plan = planCue(rule, ev, s, at, stream(11, 'bonk', ev.uid));
      if (plan) engine.play(plan);
    }
    return guards;
  };
  const fly = (count: number) => {
    cast.update(s, s.time, STEP, 290);
    cast.blows.update(s.time + 0.06, 290);
    assert.equal(lane.getChildrenByLabel('counter round', true).length, count);
    extras.update(COUNTER_FLIGHT - 0.001);
    const n = notes().length;
    frames.frame(1000 + (s.step + 24) * STEP * 1000);
    context.finish();
    extras.update(0.002);
    assert.deepEqual(notes().slice(n), ['splat']);
  };
  return { take, fly, notes, extras };
}

void test('one unpaid command sounds one rebound for each of its saved and covered boss rounds before the two receivers answer', async (t) => {
  const { s } = firstVolley(272);
  const { take, notes, fly, extras } = await hear(t, s);
  assert.deepEqual(take(), ['saved']);
  assert.deepEqual(notes(), ['rebound']);
  fly(1);
  waitFor(s, 393);
  assert.deepEqual(take(), ['covered']);
  assert.deepEqual(notes(), ['rebound', 'splat', 'rebound']);
  extras.update(0.2);
  fly(1);
  assert.deepEqual(notes(), ['rebound', 'splat', 'rebound', 'splat']);
});

for (const paid of [false, true])
  void test(`a ${paid ? 'paid' : 'fresh'} trailing guard answers two simultaneous lanes once each and shares one distant impact`, async (t) => {
    const { s, egg } = firstVolley();
    const next = s.enemies.find(
      (e) => e.kind === 'shot' && e.side !== egg.side,
    );
    if (!next) throw new Error('No opposite round');
    next.at -= 25 * STEP;
    s.meter.guard = {
      atHit: s.tally.hits,
      untilTick: s.step + 120,
      footwork: { code: 'LLRR.RR', side: 1 },
      ...(paid ? { performed: true } : {}),
    };
    const { take, notes, fly } = await hear(t, s);
    assert.deepEqual(take(), [paid ? 'covered' : 'saved', 'covered']);
    assert.deepEqual(notes(), ['rebound', 'rebound']);
    fly(2);
    assert.deepEqual(notes(), ['rebound', 'rebound', 'splat']);
  });

void test('a paid command still answers a charging boss with one bonk and one point of damage', async (t) => {
  const { s, host } = firstVolley(252);
  waitFor(s, 373);
  const hp = host.hp;
  const { take, notes } = await hear(t, s);
  assert.deepEqual(take(), ['covered']);
  assert.equal(host.hp, hp - 1);
  assert.deepEqual(notes(), ['rebound']);
});

void test('a Dung Fu return keeps the projectile sound without a guard receipt', async (t) => {
  const { s } = firstVolley();
  s.tally.hits = 20;
  s.tally.drawnSpecial = 'dung';
  const { take, notes, fly } = await hear(t, s);
  assert.deepEqual(take('S'), []);
  assert.deepEqual(notes(), ['rebound']);
  fly(1);
});

void test('a plain guard sounds once and bats the round away without hurting its owner', async (t) => {
  const { s, egg, host } = firstVolley();
  const hp = host.hp;
  s.meter.guard = { atHit: s.tally.hits, untilTick: s.step + 120 };
  const { take, notes } = await hear(t, s);
  assert.deepEqual(take(), ['saved']);
  assert.equal(s.enemies.includes(egg), false);
  assert.equal(host.hp, hp);
  assert.deepEqual(notes(), ['rebound']);
});

void test('a right perfect and a left guard on the same tick keep both returns and the credited hoof', async (t) => {
  const { s } = firstVolley();
  s.meter.guard = {
    atHit: s.tally.hits,
    untilTick: s.step + 120,
    footwork: { code: 'LLRR.RR', side: 1 },
  };
  const { take, notes, fly } = await hear(t, s);
  assert.deepEqual(take('R'), ['saved']);
  assert.deepEqual(notes(), ['kick', 'rebound', 'rebound']);
  assert.equal(s.tally.hits, 1);
  fly(2);
});
