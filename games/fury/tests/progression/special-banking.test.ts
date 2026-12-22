import { specialCost } from '../../src/sim/types/special';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  specialCharge,
  specialReady,
  nextSpecial,
} from '../../src/sim/combat/charge';
import { GUARD_TICKS, SPECIAL_TICKS } from '../../src/sim/combat/special';
import { kickable } from '../../src/sim/combat/kick';
import { furySim } from '../../src/sim/def';
import type { FuryEvent } from '../../src/sim/types/types';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { playFury } from '../support/fury-bot';

function casts(events: FuryEvent[]) {
  return events.flatMap((ev) =>
    ev.type === 'special' && ev.stage === 'fire' ? [ev.id] : [],
  );
}

void test('four seconds of pressing SPECIAL twelve times per second cannot replay any of the ten moves against empty air', () => {
  const ids = new Set<string>();
  for (const uses of [0, 1, 2, 3, 5, 8, 12, 17, 23, 98]) {
    const s = chargedWave(uses, uses === 98 ? uses : undefined);
    const id = nextSpecial(s);
    ids.add(id);
    marchingSheep(s, 8, -1);
    const ons: FuryEvent[] = [];
    for (let i = 0; i < 480; i++)
      ons.push(
        ...(i % 10 === 0 ? playButtons(s, 'S', 'S', 'S') : playButtons(s)),
      );
    assert.deepEqual(casts(ons), [id], id);
    assert.equal(s.tally.lastSpecial?.uses ?? 0, uses);
    assert.equal(s.meter.guard, undefined);
    assert.equal(specialCharge(s), specialCost(s.stop));
    assert.equal(specialReady(s), false);
    marchingSheep(s, s.time - 0.16, 1);
    assert.deepEqual(casts(playButtons(s, 'S', 'S')), [id]);
    assert.equal(s.tally.lastSpecial?.uses, uses + 1);
    assert.equal(specialCharge(s), 0);
    assert.equal(s.tally.hurts, 0);
  }
  assert.equal(ids.size, 10);
});

void test('a missed Meat Copter stays reserved while one covering second runs down and a late save pays once', () => {
  const s = chargedWave(2);
  marchingSheep(s, 12, -1);
  let launched = 0;
  const span = SPECIAL_TICKS.copter + GUARD_TICKS;
  for (let i = 0; i < span - 1; i++)
    launched += casts(playButtons(s, 'S')).length;
  marchingSheep(s, s.time - 0.32, 1);
  const save = playButtons(s, 'S');
  assert.equal(launched, 1);
  assert.deepEqual(casts(save), []);
  assert.equal(save.find((e) => e.type === 'bonk')?.guarded, 'saved');
  assert.deepEqual(s.tally.lastSpecial, { uses: 3, atHit: 15 });
  assert.equal(specialCharge(s), 0);
  marchingSheep(s, s.time - 0.32, -1);
  playButtons(s, 'S');
  assert.equal(s.tally.hurts, 1);
});

void test('mashing through the first approach on the farm cannot relaunch either returning fist at a distant sheep', () => {
  const s = furySim.create({ seed: 11 }, []);
  s.tally.hits = 40;
  s.tally.drawnSpecial = 'dung';
  s.tally.lastSpecial = { uses: 1, atHit: 20 };
  const fires: number[] = [];
  const ready: number[] = [];
  while (s.step < 410) {
    const events = s.step >= 146 ? playButtons(s, 'S') : playButtons(s);
    for (const event of events) {
      if (event.type !== 'special') continue;
      if (event.stage === 'fire') fires.push(s.step);
      else ready.push(s.step);
    }
  }
  assert.deepEqual(fires, [147]);
  assert.deepEqual(ready, []);
  assert.equal(specialCharge(s), specialCost(s.stop));
  assert.equal(specialReady(s), false);
  assert.deepEqual(s.tally.lastSpecial, { uses: 1, atHit: 20 });
});

void test('pressing SPECIAL on either side of a final kill in the same tick leaves it banked into the next wave', () => {
  for (const actions of [
    ['R', 'S'],
    ['S', 'R'],
    ['S', 'R', 'S'],
  ] as const) {
    const s = chargedWave();
    marchingSheep(s, 0, 1);
    const round = playButtons(s, ...actions);
    assert.equal(s.tally.kills, 1);
    assert.equal(s.phase, 'lull');
    assert.deepEqual(casts(round), []);
    assert.equal(s.meter.special, undefined);
    assert.equal(s.meter.guard, undefined);
    assert.equal(specialCharge(s), specialCost(s.stop));
    for (let i = 0; i < 48; i++) playButtons(s);
    assert.equal(s.phase, 'wave');
    assert.equal(specialReady(s), true);
  }
});

function returningFists(late: number) {
  const { s, host } = bossBout(3);
  s.tally.hits = 40;
  s.tally.drawnSpecial = 'dung';
  s.tally.lastSpecial = { atHit: 20, uses: 1 };
  s.meter.guard = { atHit: 40, untilTick: s.step + 1 };
  host.v = 400;
  host.at = s.time - late;
  host.next = s.time + 1;
  host.ammo = 0;
  host.path = { type: 'lunge', d: 250, span: 0.45 };
  return s;
}

void test('a missed Dung Fu can be reclaimed on an incoming boss beat and counters at the heels after a human reaction', () => {
  const s = returningFists(0);
  assert.deepEqual(
    playButtons(s).filter((e) => e.type === 'special'),
    [{ type: 'special', stage: 'ready', id: 'dung' }],
  );
  assert.equal(specialReady(s), true);
  for (let i = 0; i < 25; i++) playButtons(s);
  assert.deepEqual(casts(playButtons(s, 'S', 'S')), ['dung']);
  assert.equal(s.tally.lastSpecial?.uses, 1);
  for (let i = 0; i < 10; i++) playButtons(s);
  assert.deepEqual(s.tally.lastSpecial, { atHit: 40, uses: 2 });
  assert.equal(s.tally.hurts, 0);
});

void test('a boss retreat on the first uncovered tick cannot advertise a free replay, but a press on contact still saves the pony', () => {
  const s = returningFists(0.26);
  const timely = structuredClone(s);
  assert.deepEqual(
    playButtons(s).filter((e) => e.type === 'special'),
    [],
  );
  assert.equal(s.tally.hurts, 1);
  assert.equal(specialReady(s), false);
  assert.equal(specialCharge(s), specialCost(s.stop));
  assert.deepEqual(casts(playButtons(s, 'S')), []);
  assert.deepEqual(casts(playButtons(timely, 'S')), ['dung']);
  assert.equal(timely.tally.hurts, 0);
  assert.deepEqual(timely.tally.lastSpecial, { atHit: 40, uses: 2 });
});

void test('a refunded counter missed by a thumb stays banked through the retreat and comes back on the next lunge', () => {
  const s = returningFists(0);
  playButtons(s);
  assert.equal(specialReady(s), true);
  for (let i = 0; i < 40; i++) playButtons(s);
  assert.equal(s.tally.hurts, 1);
  assert.equal(specialReady(s), false);
  assert.deepEqual(casts(playButtons(s, 'S', 'S')), []);
  assert.equal(specialCharge(s), specialCost(s.stop));
  const host = s.enemies.find((e) => e.kind === 'boss');
  assert.ok(host?.path.type === 'hold');
  host.shove = null;
  host.at = s.time + 0.05;
  host.path = { type: 'lunge', d: 250, span: 0.45 };
  const events = playButtons(s);
  assert.deepEqual(
    events.filter((e) => e.type === 'special'),
    [{ type: 'special', stage: 'ready', id: 'dung' }],
  );
  assert.deepEqual(casts(playButtons(s, 'S')), ['dung']);
});

void test('a boss death cancels the urge to spend a saved special on a leftover escort', () => {
  for (const actions of [
    ['L', 'S'],
    ['S', 'L'],
  ] as const) {
    const { s, host } = bossBout(3, 6);
    playFury(s, () => host.hp === 1 && kickable(s, host, -1), 12);
    const extra = s.enemies.find((e) => e.kind !== 'boss' && kickable(s, e, 1));
    assert.equal(extra?.actor, 'moderator');
    assert.equal(host.hp, 1);
    assert.equal(specialReady(s), true);
    const events = playButtons(s, ...actions);
    assert.equal(s.phase, 'clear');
    assert.deepEqual(
      events.flatMap((ev) =>
        ev.type === 'kill' && ev.uid === host.uid ? [ev.cause] : [],
      ),
      ['kick'],
    );
    assert.equal(specialCharge(s), specialCost(s.stop));
    assert.deepEqual(casts(events), []);
    assert.deepEqual(
      events.flatMap((ev) =>
        ev.type === 'kill' && ev.uid === extra.uid ? [ev.cause] : [],
      ),
      ['perk'],
    );
    assert.equal(s.tally.lastSpecial, undefined);
  }
});

void test('a canceled special leaves the previous guard and the ordinary final kick intact in either button order', () => {
  const wave = chargedWave(1);
  wave.meter.guard = { atHit: 5, untilTick: 50 };
  marchingSheep(wave, 0, 1);
  const plain = structuredClone(wave);
  const kick = playButtons(plain, 'R');
  assert.equal(plain.phase, 'lull');
  assert.equal(plain.tally.kills, 1);
  assert.deepEqual(plain.meter.guard, { atHit: 5, untilTick: 50 });
  for (const order of [
    ['R', 'S'],
    ['S', 'R'],
    ['S', 'S', 'R', 'S'],
  ] as const) {
    const special = structuredClone(wave);
    assert.deepEqual(playButtons(special, ...order), kick);
    assert.deepEqual(special, plain);
  }
});

void test('a drive taking the final sheep leaves both the bank and ready helpers untouched with or without SPECIAL', () => {
  const s = chargedWave();
  const last = marchingSheep(s, 1, 1);
  s.gadgets.push({ id: 'coil', level: 1, next: 0 });
  s.missiles.push({
    uid: ++s.uid,
    kind: 'drive',
    side: 1,
    d: last.d - 4,
    end: 450,
    pierce: 1,
    chain: 0,
    big: false,
    bounced: true,
    actor: 'sheep',
  });
  const spam = structuredClone(s);
  const events = playButtons(s);
  assert.deepEqual(playButtons(spam, 'S', 'S'), events);
  assert.equal(s.phase, 'lull');
  assert.deepEqual(spam, s);
  assert.equal(s.gadgets[0]?.next, 0);
});

void test('a live chart can cover an empty gap but an exhausted wave or a passing VIP cannot start a special', () => {
  const s = chargedWave();
  assert.equal(specialReady(s), false);
  const guest = marchingSheep(s, 2, 1);
  guest.kind = 'vip';
  assert.equal(specialReady(s), false);
  const queued = marchingSheep(s, 6, -1);
  s.chart.push(queued);
  s.enemies.pop();
  assert.equal(specialReady(s), true);
  assert.deepEqual(casts(playButtons(s, 'S')), ['quake']);
});

void test('a HOOFNADO finishing a tin hat pays all four riders even if SPECIAL arrives one tap earlier', () => {
  const s = chargedWave();
  s.stop = 56;
  s.tally.hits = specialCost(s.stop);
  s.tape = [-1, -1, 1];
  s.mods.sloppy = true;
  s.mods.reach = 1.5;
  const last = marchingSheep(s, 0.2, 1);
  last.hard = true;
  last.riders = 4;
  const plain = structuredClone(s);
  const events = playButtons(plain, 'R');
  assert.equal(plain.phase, 'lull');
  assert.equal(plain.tally.kills, 5);
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'scatter' ? [e.count] : [])),
    [3, 1],
  );
  assert.deepEqual(playButtons(s, 'S', 'R', 'S'), events);
  assert.deepEqual(s, plain);
});
