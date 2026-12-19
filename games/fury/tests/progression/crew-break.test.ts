import assert from 'node:assert/strict';
import test from 'node:test';
import { stepGadgets } from '../../src/sim/gear/gadgets';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { createFury } from '../../src/sim/sim';
import { noteKick } from '../../src/sim/gear/tricks';
import type { FuryState } from '../../src/sim/types/types';
import { marchingSheep } from '../combat/entrants';

function queue() {
  const s = createFury({ seed: 88 });
  s.phase = 'wave';
  s.stop = 21;
  s.grid.beat = 0.25;
  s.grid.zero = 0;
  s.gadgets = [
    { id: 'coil', level: 3, next: 0 },
    { id: 'cod', level: 2, next: 0 },
    { id: 'sheepish', level: 3, next: 0 },
  ];
  return s;
}

function trigger(s: FuryState, time: number) {
  s.time = time;
  s.events.length = 0;
  s.enemies.length = 0;
  marchingSheep(s, time + 0.95, -1);
  marchingSheep(s, time + 1, 1);
  stepGadgets(s);
  return s.events.flatMap((ev) => (ev.type === 'gadget' ? [ev.id] : []));
}

void test('a maxed coil and two more helpers share one turn and respect the waiting order over 24 seconds', () => {
  const s = queue();
  const shots = [];
  for (let i = 0; i < 96; i++) {
    const ids = trigger(s, i / 4);
    if (ids.length) shots.push([s.time, ...ids]);
  }
  assert.deepEqual(shots, [
    [0, 'coil', 'coil'],
    [8, 'cod'],
    [16, 'sheepish'],
  ]);
});

void test('a queued zap waits through a Jackhammer, an armed sweep and the last second of special protection', () => {
  const s = queue();
  s.tape = [1, 1];
  noteKick(s, 1, 'perfect');
  assert.equal(s.tally.tricks, 1);
  assert.deepEqual(trigger(s, 0), []);
  assert.deepEqual(trigger(s, 1), []);
  s.meter.sweep.until = 2;
  assert.deepEqual(trigger(s, 1.75), []);
  s.meter.guard = { untilTick: 300, atHit: 5 };
  assert.deepEqual(trigger(s, 2), []);
  delete s.meter.guard;
  assert.deepEqual(trigger(s, 2.5), ['coil', 'coil']);
});

void test('a crew blast and its echo spare kickable bodies, perched bosses and shots even when a bomber detonates', () => {
  for (const kind of ['gas', 'drive'] as const) {
    const s = queue();
    s.gadgets = [];
    s.mods.echo = true;
    const tnt = marchingSheep(s, 0.7, 1);
    tnt.kind = 'bomber';
    tnt.actor = 'tnt';
    tnt.d = 221;
    tnt.x = 221;
    const close = marchingSheep(s, 0, 1);
    close.d = 110;
    close.x = 110;
    const boss = marchingSheep(s, 1, 1);
    boss.kind = 'boss';
    boss.actor = 'diva';
    boss.path = { type: 'hold', d: 250 };
    boss.d = 250;
    boss.hp = 8;
    boss.maxHp = 8;
    boss.count = 2;
    const pitch = marchingSheep(s, 0.68, 1);
    pitch.kind = 'shot';
    pitch.d = 228;
    const far = marchingSheep(s, 1.1, 1);
    s.missiles.push({
      uid: ++s.uid,
      kind,
      side: 1,
      d: 219,
      end: 460,
      pierce: 1,
      chain: 0,
      big: false,
      bounced: true,
      actor: 'sheep',
      ...(kind === 'drive' ? { cause: 'gadget' as const } : {}),
    });
    stepMissiles(s);
    assert.equal(s.tally.kills, 2, kind);
    assert.equal(s.enemies.includes(far), false);
    assert.equal(s.strikes[0]?.cause, 'gadget');
    const next = marchingSheep(s, 1.1, 1);
    s.time = 0.42;
    stepGadgets(s);
    assert.equal(s.enemies.includes(next), false);
    assert.deepEqual(
      s.enemies.map((e) => e.uid),
      [close.uid, boss.uid, pitch.uid],
    );
    assert.equal(boss.hp, 8);
  }
});
