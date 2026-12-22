import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_BEAT, STEP } from '../../src/sim/tuning';
import { placeEnemy } from '../../src/sim/combat/paths';
import { autoInSight, stepSuper, unleash } from '../../src/sim/combat/supers';
import { directedLane } from '../../src/sim/gear/crew';
import { resolveTap } from '../../src/sim/combat/kick';
import {
  DROP_TIME,
  gooseGuards,
  stepGadgets,
} from '../../src/sim/gear/gadgets';
import { createFury, stepFury } from '../../src/sim/sim';
import type { FuryState } from '../../src/sim/types/types';
import { marchingSheep } from '../combat/entrants';
import { bossBout, firstExchange } from '../combat/late-cast';

function shift() {
  const s = createFury({ seed: 88, perks: ['fridge'] });
  s.phase = 'wave';
  s.gadgets = [{ id: 'fridge', next: 0, level: 1 }];
  s.grid.beat = 0.48;
  return s;
}

function later(s: FuryState, time: number) {
  s.time = time;
  stepGadgets(s);
}

void test('a coil can interrupt an exposed lunge but leaves the boss to show its attack from the perch', () => {
  const { s, host } = bossBout(6);
  const before = host.hp;
  while (host.path.type === 'arc' && s.step < 240) stepFury(s);
  assert.equal(host.path.type, 'hold');
  assert.equal(host.d, 250);
  s.gadgets = [{ id: 'coil', level: 1, next: 0 }];
  stepFury(s);
  assert.equal(host.hp, before);
  firstExchange(s, host);
  assert.equal(host.path.type, 'lunge');
  assert.equal(host.hp, before);
  while (s.step < 240 && host.hp === before) stepFury(s);
  assert.equal(host.hp, before - 1);
  assert.equal(host.path.type, 'hold');
  assert.equal(s.events.find((ev) => ev.type === 'gadget')?.target, host.uid);
});

void test('a fridge whose order died in transit spools a fish at the next back row without touching the close attacker', () => {
  const s = shift();
  marchingSheep(s, 1.5, 1);
  stepGadgets(s);
  s.enemies.length = 0;
  const mine = marchingSheep(s, 0.5, 1);
  later(s, DROP_TIME);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [mine.uid],
  );
  const next = marchingSheep(s, 2, -1);
  later(s, DROP_TIME + 0.25);
  const fish = s.events.find(
    (ev) => ev.type === 'gadget' && ev.target === next.uid,
  );
  assert.equal(fish?.type, 'gadget');
  assert.equal(fish.id, 'fridge');
  assert.equal(fish.side, -1);
  assert.equal(s.enemies.length, 2);
  later(s, s.time + fish.delay);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [mine.uid],
  );
  later(s, 4);
  assert.equal(s.freezer, undefined);
});

void test('the fridge cannot take the last tap from a waiting hoof when its fish closes in', () => {
  const s = shift();
  marchingSheep(s, 1.35, 1);
  stepGadgets(s);
  s.enemies.length = 0;
  later(s, DROP_TIME);
  const sheep = marchingSheep(s, 2, 1);
  later(s, DROP_TIME + 0.3);
  assert.equal(s.freezer?.shot?.uid, sheep.uid);
  sheep.d = 100;
  sheep.x = 100;
  later(s, DROP_TIME + 0.6);
  assert.equal(s.enemies[0]?.uid, sheep.uid);
});

void test('a steered Curly Coil prioritises the lane of a planted kick but a random flail cannot redirect it', () => {
  const list = (distance: number) => {
    const s = createFury({ seed: 88, perks: ['coil'] });
    s.stop = 14;
    s.phase = 'wave';
    s.gadgets = [{ id: 'coil', level: 1, next: 0 }];
    marchingSheep(s, distance, 1);
    const left = marchingSheep(s, 1.5, -1);
    const right = marchingSheep(s, 1.25, 1);
    resolveTap(s, 1);
    stepGadgets(s);
    const event = s.events.find((e) => e.type === 'gadget');
    return { target: event?.target, left: left.uid, right: right.uid };
  };
  const aimed = list(0);
  assert.equal(aimed.target, aimed.right);
  const blind = list(0.15);
  assert.equal(blind.target, blind.left);
});

void test('entering world ten hires a fridge even without a shop roll and retrying never grants a duplicate', () => {
  const s = createFury({ seed: 42 });
  s.stop = 8;
  s.phase = 'travel';
  s.since = -5;
  stepFury(s);
  assert.equal(s.stop, 9);
  assert.deepEqual(s.perks, ['fridge']);
  assert.equal(s.gadgets[0]?.level, 1);
  const retry = createFury({ seed: s.seed, resume: s.checkpoint });
  assert.deepEqual(retry.perks, ['fridge']);
  assert.equal(retry.gadgets[0]?.level, 1);
});

void test('a late checkpoint from before recruitment restores every past helper once and keeps paid levels', () => {
  const s = createFury({
    seed: 51,
    perks: ['magnet', 'coil', 'coil', 'helmet'],
  });
  s.checkpoint.stop = 33;
  const restored = createFury({ seed: 51, resume: s.checkpoint });
  assert.deepEqual(restored.perks, [
    'magnet',
    'coil',
    'coil',
    'helmet',
    'fridge',
    'sheepish',
    'frog',
    'cod',
  ]);
  const again = createFury({ seed: 51, resume: restored.checkpoint });
  assert.deepEqual(again.perks, restored.perks);
  assert.equal(again.gadgets.find((g) => g.id === 'coil')?.level, 2);
  assert.deepEqual(s.checkpoint.perks, ['magnet', 'coil', 'coil', 'helmet']);
});

void test('a planted kick aims the next assist without accelerating either machine or spending the guard goose', () => {
  const s = createFury({ seed: 2, perks: ['honk', 'coil', 'frog'] });
  s.stop = 16;
  s.grid.beat = 0.5;
  s.phase = 'wave';
  s.gadgets = [
    { id: 'honk', level: 1, next: 1 },
    { id: 'frog', level: 2, next: 4 },
    { id: 'coil', level: 1, next: 2 },
  ];
  marchingSheep(s, 0, -1);
  resolveTap(s, -1);
  assert.deepEqual(
    s.gadgets.map((g) => g.next),
    [1, 4, 2],
  );
  assert.equal(s.orders?.side, -1);
  later(s, 0.5);
  assert.equal(s.orders, undefined);
});

void test('the fridge and its aftershock both leave a long rampage kick to Buttercup', () => {
  const s = shift();
  s.mods.echo = true;
  s.mods.reach = 1.25;
  s.meter.until = 3;
  const close = marchingSheep(s, 0.65, 1);
  marchingSheep(s, 1.45, 1);
  stepGadgets(s);
  later(s, DROP_TIME);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [close.uid],
  );
  const next = marchingSheep(s, 1.6, 1);
  later(s, DROP_TIME + 0.41);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [close.uid],
  );
  assert.deepEqual(
    s.events
      .filter((e) => e.type === 'kill')
      .map((e) => e.uid)
      .at(-1),
    next.uid,
  );
  assert.equal(s.events.filter((e) => e.type === 'blast').length, 2);
});

function machineAt(offset: number, tick: number) {
  const s = shift();
  s.levelStep = offset;
  s.step = offset + tick;
  s.time = s.step * STEP;
  s.grid.beat = DEFAULT_BEAT;
  s.grid.zero = offset * STEP;
  return s;
}

void test('the crew can drop a fridge exactly 156 ticks after a finisher on both clocks but never before', () => {
  for (const offset of [0, 87240]) {
    for (const wait of [0, STEP / 1000]) {
      const s = machineAt(offset, 1610);
      s.crewAt = (s.step - 156) * STEP + 1.3 + wait;
      marchingSheep(s, s.time + 1.4, 1);
      stepGadgets(s);
      assert.equal(s.freezer?.side, wait ? undefined : 1);
    }
  }
});

void test('a planted order expires on the reload beat and a paired fridge and frog never fire apart on that beat', () => {
  for (const offset of [0, 44702]) {
    for (const wait of [0, STEP / 1000]) {
      const s = machineAt(offset, 3414);
      const next = (s.step - 50) * STEP + s.grid.beat + wait;
      s.orders = { side: 1, until: next };
      assert.equal(directedLane(s), wait ? 1 : 0);
      s.gadgets = [
        { id: 'frog', level: 1, next },
        { id: 'fridge', level: 1, next },
      ];
      marchingSheep(s, s.time + 1.4, 1);
      marchingSheep(s, s.time + 1.4, -1);
      stepGadgets(s);
      const fire = s.events.find((e) => e.type === 'gadget');
      assert.equal(fire?.id, wait ? undefined : 'fridge');
      assert.equal(fire?.frogs?.length, wait ? undefined : 1);
      assert.equal(s.orders?.side, wait ? 1 : undefined);
    }
  }
});

void test('the first machine keeps a tied reload slot without jumping ahead of an older order', () => {
  for (const offset of [0, 44702]) {
    for (const wait of [0, STEP / 1000]) {
      const s = machineAt(offset, 3415);
      const next = (s.step - 51) * STEP + s.grid.beat + wait;
      s.gadgets = [
        { id: 'cod', level: 1, next },
        { id: 'coil', level: 1, next: (s.step - 1) * STEP },
      ];
      marchingSheep(s, s.time + 1, 1);
      stepGadgets(s);
      const shot = s.events.find((e) => e.type === 'gadget');
      assert.equal(shot?.id, wait ? 'coil' : 'cod');
    }
  }
});

void test('a guard goose can take the first hit on its twenty-fourth beat without stealing one just before', () => {
  for (const offset of [0, 44702]) {
    for (const wait of [0, STEP / 1000]) {
      const s = machineAt(offset, 1202);
      const next = (s.step - 1200) * STEP + 24 * s.grid.beat + wait;
      s.gadgets = [{ id: 'honk', level: 1, next }];
      const guest = marchingSheep(s, s.time, 1);
      assert.equal(gooseGuards(s, guest), wait === 0);
    }
  }
});

void test('a flying fish picks the first equally distant guest but prefers a genuinely farther one', () => {
  for (const offset of [0, 87240]) {
    for (const lead of [0, STEP / 1000]) {
      const s = machineAt(offset, 1610);
      s.freezer = {
        side: 1,
        d: 260,
        land: s.time - 1,
        next: s.time,
        until: s.time + 1,
        ammo: 1,
      };
      const first = marchingSheep(s, s.time + STEP + 69 * STEP, 1);
      const second = marchingSheep(s, s.time + 70 * STEP + lead, 1);
      for (const e of [first, second]) {
        e.v = 420;
        placeEnemy(e, s.time);
      }
      stepGadgets(s);
      assert.equal(s.freezer.shot?.uid, lead ? second.uid : first.uid);
    }
  }
});

void test('the AUTO opener and its sweep both include a guest on the last pixel and spare one just behind', () => {
  for (const offset of [0, 361274]) {
    for (const wait of [0, STEP / 1000]) {
      for (const sweep of [false, true]) {
        const s = machineAt(offset, 315);
        s.stop = 73;
        const guest = marchingSheep(s, s.time + 0.8 + wait, -1);
        guest.v = sweep ? 310 : 410;
        placeEnemy(guest, s.time);
        if (sweep) {
          s.meter.sweep = { side: -1, until: s.time + STEP, chain: 0 };
          stepSuper(s);
        } else {
          s.meter.armed = true;
          assert.equal(autoInSight(s, -1), wait === 0);
          if (!wait) unleash(s, -1);
        }
        assert.equal(s.tally.kills, wait ? 0 : 1);
      }
    }
  }
});
