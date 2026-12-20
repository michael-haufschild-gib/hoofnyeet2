import assert from 'node:assert/strict';
import test from 'node:test';
import { specialReady } from '../../src/sim/combat/charge';
import { furySim, type FuryAction } from '../../src/sim/def';
import { STEP } from '../../src/sim/tuning';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { marchingSheep } from './entrants';
import { stageWave } from './venue-run';

type Press = [tick: number, key: 'L' | 'R' | 'S'];
const RUN: Press[] = [
  [12, 'L'],
  [31, 'R'],
  [52, 'L'],
  [76, 'R'],
  [97, 'L'],
];

function tick(s: FuryState, ...actions: FuryAction[]) {
  const out: FuryEvent[] = [];
  furySim.step(s, actions, out);
  return out;
}

function until(s: FuryState, at: number) {
  const out: FuryEvent[] = [];
  while (s.step < at && s.phase !== 'dead') furySim.step(s, [], out);
  assert.equal(s.step, at);
  return out;
}

/** A fourth centre exactly 250 out at tick 120. Only the last tap can score. */
function lineup(presses = RUN, s = stageWave(5)) {
  const edge = marchingSheep(s, 1.79, 1);
  for (const [at, key] of presses) {
    until(s, at - 1);
    tick(s, key);
  }
  until(s, 119);
  const target = marchingSheep(s, 1.14, 1);
  const left = marchingSheep(s, 1.73, -1);
  const back = marchingSheep(s, 1.69, -1);
  return { s, edge, target, left, back };
}

function stages(out: FuryEvent[]) {
  return out.filter((e) => e.type === 'detonation').map((e) => e.stage);
}

void test('six taps in 108 ticks launch once on a real hit into four bodies before the kick', () => {
  const { s, edge, target } = lineup();
  s.tally.hits = 19;
  const out = tick(s, 'R');
  assert.equal(edge.d, 250);
  assert.equal(s.tally.hits, 20);
  assert.equal(s.tally.whiffs, 5);
  assert.equal(s.pony.lastKick.grade, 'good');
  assert.equal(s.enemies.length, 3);
  assert.equal(specialReady(s), true);
  assert.deepEqual(stages(out), ['launch']);
  assert.equal(s.meter.detonationTick, 120);
  assert.equal(s.tally.lastDetonationStop, 4);
  assert.equal(s.checkpoint.tally.lastDetonationStop, undefined);
  const kill = out.find((e) => e.type === 'kill');
  assert.equal(kill?.uid, target.uid);
  assert.equal(kill?.cause, 'kick');
});

void test('five attempts, 109 ticks, only one of either hoof or counting S do not qualify', () => {
  const misses: Press[][] = [
    RUN.slice(1),
    [[11, 'L'], ...RUN.slice(1)],
    RUN.map(([at]) => [at, 'L']),
    RUN.map(([at]) => [at, at === 52 ? 'L' : 'R']),
    [[12, 'S'], ...RUN.slice(1)],
  ];
  for (const presses of misses) {
    const { s } = lineup(presses);
    assert.deepEqual(stages(tick(s, 'R')), []);
    assert.equal(s.tally.hits, 1);
  }
});

void test('two thumbs count once each on one tick and a repeated leg counts again after nine ticks', () => {
  for (const gap of [8, 9]) {
    const { s } = lineup([[12, 'L'], [12 + gap, 'L'], ...RUN.slice(2)]);
    assert.deepEqual(stages(tick(s, 'R')), gap === 9 ? ['launch'] : []);
  }
  const { s, left } = lineup([]);
  // Two simultaneous pairs in the window, plus a third on impact.
  const pairs = stageWave(5);
  marchingSheep(pairs, 1.79, 1);
  until(pairs, 11);
  tick(pairs, 'L', 'R');
  until(pairs, 65);
  tick(pairs, 'R', 'L');
  until(pairs, 119);
  marchingSheep(pairs, 1.14, 1);
  marchingSheep(pairs, 1.14, -1);
  marchingSheep(pairs, 1.69, -1);
  left.at = 1.14;
  assert.deepEqual(stages(tick(s, 'L', 'R', 'L', 'R', 'L', 'R')), []);
  assert.deepEqual(stages(tick(pairs, 'L', 'R')), ['launch']);
  assert.equal(pairs.tally.hits, 2);
  assert.deepEqual(pairs.pony.queued, { '-1': null, '1': null });
});

void test('a buffered kick released without a fresh tap and a fresh whiff cannot set off a bomb', () => {
  const { s } = lineup([...RUN.slice(0, 4), [105, 'R'], [114, 'R']]);
  assert.deepEqual(stages(tick(s)), []);
  assert.equal(s.tally.hits, 1);
  const whiff = lineup().s;
  assert.deepEqual(stages(tick(whiff, 'L')), []);
  assert.equal(whiff.tally.hits, 0);
});

void test('a fourth body outside 250, everyone on one side or a bonus anywhere keep the flight grounded', () => {
  const changes: ((row: ReturnType<typeof lineup>) => void)[] = [
    ({ edge }) => {
      edge.at += 0.001;
    },
    ({ left, back }) => {
      left.side = back.side = 1;
    },
    ({ s }) => {
      marchingSheep(s, 2.5, -1).kind = 'vip';
    },
    ({ s }) => {
      marchingSheep(s, 2.5, 1).kind = 'pinata';
    },
    ({ s }) => {
      s.phase = 'boss';
    },
    ({ s }) => {
      s.phase = 'lull';
    },
    ({ s }) => {
      s.phase = 'travel';
    },
    ({ s }) => {
      s.phase = 'pick';
    },
    ({ s }) => {
      s.tutorial = true;
      s.stop = 0;
    },
  ];
  for (const change of changes) {
    const row = lineup();
    change(row);
    assert.deepEqual(stages(tick(row.s, 'R')), []);
  }
});

void test('the fresh Daily hint keeps the same six-press crowd burst as a returning player', () => {
  for (const tutorial of [false, 'hints'] as const) {
    const stage = stageWave(1);
    stage.tutorial = tutorial;
    const { s } = lineup(RUN, stage);
    assert.deepEqual(stages(tick(s, 'R')), ['launch']);
    assert.equal(s.meter.detonationTick, 120);
  }
});

void test('an armed or newly earned weapon, copy, sweep or manual special retains priority over a burst', () => {
  const changes: ((s: FuryState) => void)[] = [
    (s) => {
      s.meter.armed = true;
    },
    (s) => {
      s.meter.meter = 0.99;
    },
    (s) => {
      s.meter.copyAt = 1.2;
    },
    (s) => {
      s.meter.sweep.until = 2;
    },
  ];
  for (const change of changes) {
    const { s } = lineup();
    change(s);
    assert.deepEqual(stages(tick(s, 'R')), []);
  }
  const { s } = lineup();
  s.tally.hits = 19;
  const out = tick(s, 'R', 'S');
  assert.deepEqual(stages(out), []);
  assert.equal(s.meter.special?.startTick, 120);
});

void test('takeoff and flight shelter Buttercup until the exact +110 tick hit, including an incoming bomb', () => {
  const { s, left, back, edge } = lineup();
  left.at = 0.72;
  left.kind = 'bomber';
  left.v = 600;
  edge.kind = 'tank';
  edge.hp = 30;
  edge.hard = true;
  back.kind = 'dodger';
  back.path = { type: 'arc', at: 1, span: 2, apex: 270, from: -240, to: 240 };
  s.pony.helmet = true;
  assert.deepEqual(stages(tick(s, 'R')), ['launch']);
  assert.deepEqual(stages(until(s, 229)), []);
  assert.equal(s.meter.detonationTick, 120);
  assert.equal(s.tally.kills, 1);
  assert.ok(left.x < 0 && left.d <= 68);
  const barrel = marchingSheep(s, 4, 1);
  barrel.kind = 'thrower';
  barrel.path = { type: 'hold', d: 260 };
  barrel.ammo = 1;
  barrel.next = 230 * STEP + 2.5 * s.grid.beat;
  const landing = tick(s);
  assert.deepEqual(stages(landing), ['land']);
  assert.equal(s.meter.detonationTick, undefined);
  assert.equal(s.tally.hurts, 0);
  assert.equal(s.pony.helmet, true);
  assert.equal(s.tally.kills, 6);
  assert.equal(s.tally.coins, 5);
  assert.equal(s.enemies.length, 0);
  const kills = landing.filter((e) => e.type === 'kill');
  assert.deepEqual(kills.map((e) => e.kind).sort(), [
    'bomber',
    'dodger',
    'shot',
    'tank',
    'thrower',
  ]);
  assert.equal(
    kills.every((e) => e.cause === 'detonation'),
    true,
  );
  assert.equal(s.phase, 'lull');
  const stray = marchingSheep(s, 3, 1);
  assert.deepEqual(stages(tick(s)), []);
  assert.equal(s.enemies[0], stray);
});

void test('a midair double Perfect can empty the wave without bringing a boss in before landing', () => {
  const { s, edge, left, back } = lineup();
  edge.at = 1.42;
  left.at = 1.29;
  back.at = 1.43;
  s.wave = 1;
  s.meter.until = 3;
  assert.deepEqual(stages(tick(s, 'R')), ['launch']);
  const kick = tick(s, 'L');
  assert.equal(kick.filter((e) => e.type === 'launch').length, 2);
  assert.equal(s.tally.hits, 2);
  assert.equal(s.tally.perfects, 2);
  assert.equal(s.enemies.length, 0);
  assert.deepEqual(stages(until(s, 229)), []);
  assert.equal(s.phase, 'wave');
  assert.deepEqual(stages(tick(s)), ['land']);
  assert.equal(s.phase, 'lull');
  assert.equal(s.meter.until, 3);
  until(s, 280);
  assert.equal(s.phase, 'boss');
  assert.equal(s.tally.bosses, 0);
  assert.equal(
    s.enemies.some((e) => e.kind === 'boss'),
    true,
  );
});

void test('a charged S just before touchdown still fires, while VIPs and banks entering midair survive', () => {
  const { s } = lineup();
  s.tally.hits = 20;
  tick(s, 'R');
  until(s, 228);
  const vip = marchingSheep(s, 2.1, -1);
  vip.kind = 'vip';
  const bank = marchingSheep(s, 2.2, 1);
  bank.kind = 'pinata';
  tick(s, 'S');
  assert.equal(s.meter.special?.startTick, 229);
  assert.deepEqual(s.tally.lastSpecial, { atHit: 21, uses: 1 });
  assert.deepEqual(stages(tick(s)), ['land']);
  assert.deepEqual(s.enemies, [vip, bank]);
  assert.equal(s.tally.monstered, 0);
});

void test('a blast locks only its stop and the next two, not an unspent checkpoint', () => {
  for (const stop of [4, 5, 6, 7]) {
    const { s } = lineup(RUN, stageWave(stop + 1));
    s.tally.lastDetonationStop = 4;
    assert.deepEqual(stages(tick(s, 'R')), stop === 7 ? ['launch'] : []);
  }
  const { s } = lineup();
  tick(s, 'R');
  const retry = furySim.create({ seed: s.seed, resume: s.checkpoint }, []);
  retry.phase = 'wave';
  assert.deepEqual(stages(tick(lineup(RUN, retry).s, 'R')), ['launch']);
});

void test('a jackhammer can arm and fire a copied super in flight without either power stealing its cooldown', () => {
  const { s, target } = lineup();
  target.at = 1.04;
  s.meter.meter = 0.9;
  s.mods.encore = true;
  s.tape = [1];
  assert.deepEqual(stages(tick(s, 'R')), ['launch']);
  assert.deepEqual(s.tape, [1, 1]);
  until(s, 130);
  marchingSheep(s, s.time + 0.04, 1);
  const third = tick(s, 'R');
  assert.equal(third.find((e) => e.type === 'trick')?.id, 'jackhammer');
  assert.equal(s.meter.armed, true);
  const fired = tick(s, 'L');
  assert.equal(fired.find((e) => e.type === 'super')?.side, -1);
  assert.ok(s.meter.copyAt > 230 * STEP);
  assert.deepEqual(stages(until(s, 230)), ['land']);
  until(s, 308);
  assert.equal(s.meter.armed, true);
  assert.equal(s.meter.copy, true);
  assert.equal(s.tally.lastDetonationStop, 4);
});

void test('a ball launched at touchdown still reaches every pin and pays the strike jackpot', () => {
  // Stage the pilot explicitly, beyond the seven automatic welcome waves.
  const { s } = lineup(RUN, stageWave(8));
  s.meter.until = 3;
  tick(s, 'R', 'L');
  until(s, 229);
  const pilot = marchingSheep(s, s.time + 0.03, 1);
  pilot.actor = 'pilot';
  const ball = marchingSheep(s, s.time, 1);
  ball.kind = 'pinata';
  ball.actor = 'gutterBall';
  for (let i = 1; i <= 3; i += 1) {
    const pin = marchingSheep(s, s.time + i * 0.24, 1);
    pin.kind = 'pinata';
    pin.actor = 'pulletPin';
  }
  const landing = tick(s, 'R');
  assert.deepEqual(stages(landing), ['land']);
  // The other Rampage victim launches a fraction ahead of the ball.
  assert.deepEqual(
    s.missiles.map((m) => m.actor),
    ['pilot', 'gutterBall'],
  );
  assert.equal(s.missiles[0]?.uid, pilot.uid);
  assert.equal(s.missiles[1]?.uid, ball.uid);
  const bonus = until(s, 260).filter((e) => e.type === 'jackpot');
  assert.deepEqual(
    bonus.map((e) => [e.prize, e.coins]),
    [['strike', 12]],
  );
});
