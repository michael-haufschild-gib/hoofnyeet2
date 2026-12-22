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
import { barrelBout, bossBout, bossLaunch } from '../combat/late-cast';
import { sparringRing } from '../headliners/rehearsal';
import { furySoundPage } from '../support/sound-page';

function waitFor(s: FuryState, tick: number) {
  while (s.step < tick) playButtons(s);
  assert.equal(s.phase, 'boss');
}

// A same-clock projectile + lunge collision needs a deliberately loaded suit.
function stagedVolley(first?: number) {
  const { s, host } = barrelBout(29);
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

async function savedRound(t: TestContext, s: FuryState) {
  const recording = await hear(t, s);
  assert.deepEqual(recording.take(), ['saved']);
  assert.deepEqual(recording.notes(), ['rebound']);
  recording.fly(1);
  return recording;
}

function liveAct(stop: number) {
  const { s, host } = bossBout(stop);
  let tick = stop === 51 ? 239 : 245;
  const hand = stop === 51 ? 'L' : 'R';
  for (const tap of [hand, hand, 'P', 'sDown'] as const) {
    waitFor(s, tick - 1);
    playButtons(s, tap);
    tick += 20;
  }
  waitFor(s, tick - 13);
  playButtons(s, 'sUp');
  assert.equal(
    s.meter.special?.footwork?.code,
    stop === 51 ? 'LLRR.LL' : 'LLRR.RR',
  );
  return { s, host };
}

void test('the real Postmaster and Claw sound a saved stamp and a covered pod with one paid receipt and no guard on the intervening swipe', async (t) => {
  const { s, host } = liveAct(51);
  const guest = s.enemies[1];
  if (!guest) assert.fail('missing Claw');
  assert.deepEqual([host.actor, guest.actor], ['postmaster', 'claw']);
  const hp = [host.hp, guest.hp];
  waitFor(s, 347);
  const { take, notes, fly, extras } = await savedRound(t, s);
  const strike = playButtons(s);
  assert.equal(strike.find((e) => e.type === 'hit')?.kind, 'shot');
  assert.equal(
    strike.some((e) => e.type === 'bonk'),
    false,
  );
  waitFor(s, 415);
  assert.deepEqual(take(), ['covered']);
  extras.update(0.2);
  fly(1);
  assert.deepEqual(notes(), ['rebound', 'splat', 'rebound', 'splat']);
  assert.deepEqual([host.hp + 1, guest.hp + 1], hp);
  assert.equal(s.tally.hurts, 0);
});

void test('a paid guard answers the real hundredth charge and both subsequent Claw pods exactly once', async (t) => {
  const { s, host } = liveAct(99);
  waitFor(s, 346);
  const receipt = playButtons(s);
  assert.deepEqual(
    receipt.filter((e) => e.type === 'footwork').map((e) => e.code),
    ['LLRR.RR'],
  );
  const { take, notes, extras, fly } = await hear(t, s);
  const before = host.hp;
  for (const tick of [355, 381, 416]) {
    waitFor(s, tick - 1);
    assert.deepEqual(take(), ['covered']);
    if (tick === 355) assert.equal(host.hp, before - 1);
    else {
      fly(1);
      extras.update(0.2);
    }
  }
  assert.deepEqual(notes(), [
    'rebound',
    'rebound',
    'splat',
    'rebound',
    'splat',
  ]);
  assert.equal(s.tally.hurts, 0);
});

void test('one unpaid command sounds one rebound for each of its saved and covered boss rounds before the two receivers answer', async (t) => {
  const { s } = stagedVolley(272);
  const { take, notes, fly, extras } = await savedRound(t, s);
  waitFor(s, 393);
  assert.deepEqual(take(), ['covered']);
  assert.deepEqual(notes(), ['rebound', 'splat', 'rebound']);
  extras.update(0.2);
  fly(1);
  assert.deepEqual(notes(), ['rebound', 'splat', 'rebound', 'splat']);
});

for (const paid of [false, true])
  void test(`a ${paid ? 'paid' : 'fresh'} trailing guard answers two simultaneous lanes once each and shares one distant impact`, async (t) => {
    const { s, egg } = stagedVolley();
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
  const { s, host } = stagedVolley(252);
  waitFor(s, 373);
  const hp = host.hp;
  const { take, notes } = await hear(t, s);
  assert.deepEqual(take(), ['covered']);
  assert.equal(host.hp, hp - 1);
  assert.deepEqual(notes(), ['rebound']);
});

void test('a Dung Fu return keeps the projectile sound without a guard receipt', async (t) => {
  const { s } = stagedVolley();
  s.tally.hits = 20;
  s.tally.drawnSpecial = 'dung';
  const { take, notes, fly } = await hear(t, s);
  assert.deepEqual(take('S'), []);
  assert.deepEqual(notes(), ['rebound']);
  fly(1);
});

void test('a plain guard sounds once and bats the round away without hurting its owner', async (t) => {
  const { s, egg, host } = stagedVolley();
  const hp = host.hp;
  s.meter.guard = { atHit: s.tally.hits, untilTick: s.step + 120 };
  const { take, notes } = await hear(t, s);
  assert.deepEqual(take(), ['saved']);
  assert.equal(s.enemies.includes(egg), false);
  assert.equal(host.hp, hp);
  assert.deepEqual(notes(), ['rebound']);
});

void test('a right perfect and a left guard on the same tick keep both returns and the credited hoof', async (t) => {
  const { s } = stagedVolley();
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
