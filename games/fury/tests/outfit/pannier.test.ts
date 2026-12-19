import assert from 'node:assert/strict';
import test from 'node:test';
import { explode } from '../../src/sim/combat/blast';
import { modsFor } from '../../src/sim/gear/perks';
import { GADGETS, PERK_IDS, type PerkId } from '../../src/sim/types/perk-ids';
import type { FuryEvent } from '../../src/sim/types/types';
import type { PonyView } from '../../src/view/pony-view';
import { marchingSheep } from '../combat/entrants';
import { ponyRing } from '../rigs/pony-ring';

function clasp(pony: PonyView, expected: PerkId) {
  const bag = pony.view.getChildByLabel('saddlebags', true);
  if (!bag) assert.fail('Missing saddlebag');
  const rows = bag.getChildrenByLabel('girth');
  assert.equal(rows.length, 1);
  const pins = rows.flatMap((row) => row.children);
  const shown = pins.filter((pin) => pin.getChildByLabel('plate')?.visible);
  assert.deepEqual(
    shown.map((pin) => pin.label),
    [expected],
  );
  const pin = shown[0];
  if (!pin) assert.fail('Missing ' + expected);
  return pin;
}

const COINS: FuryEvent = { type: 'coins', n: 2, x: 120, y: 60 };
const AUTO: FuryEvent = { type: 'armed', weapon: 'boot' };

void test('a full kit puts the newest charm on one small leather pouch and can swing all sixteen charms into view', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = [...PERK_IDS, ...GADGETS, ...GADGETS];
  draw();
  const row = clasp(pony, 'valve').parent;
  if (!row) assert.fail('Missing girth');
  const pins = row.children.slice();
  const cargo = PERK_IDS.filter((id) => row.getChildByLabel(id));
  assert.equal(pins.length, 16);
  assert.equal(cargo.length, 16);
  const pouch = row.parent?.getChildByLabel('leather');
  assert.deepEqual([pouch?.width, pouch?.height], [29, 24]);
  for (const id of cargo) {
    const mounted = row.getChildByLabel(id);
    state.time += 2.1;
    pony.outfit.cue(state, { type: 'proc', perk: id });
    state.time += 0.06;
    draw();
    const pin = clasp(pony, id);
    assert.equal(pin, mounted);
    assert.equal(pin.getChildByLabel('plate')?.width, 26);
    assert.ok(pin.scale.x > 1.4, id);
  }
  assert.deepEqual(row.children, pins);
});

void test('a piano beats coins, trick and AUTO on the same tick and a photocopy stays on the clasp through a stream of coins', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = ['magnet', 'piano', 'pepper', 'carbon', 'confetti'];
  draw();
  const trick: FuryEvent = { type: 'trick', id: 'scissor', side: 1 };
  const piano: FuryEvent = { type: 'piano', side: -1 };
  for (const ev of [COINS, AUTO, trick, piano, trick, AUTO, COINS])
    pony.outfit.cue(state, ev);
  state.time += 0.06;
  draw();
  assert.ok(clasp(pony, 'piano').scale.x > 1.4);
  state.time += 0.6;
  pony.outfit.cue(state, { type: 'proc', perk: 'carbon' });
  pony.outfit.cue(state, AUTO);
  for (let i = 0; i < 18; i++) {
    state.time += 0.1;
    pony.outfit.cue(state, COINS);
    draw();
    clasp(pony, 'carbon');
  }
  state.time += 0.3;
  pony.outfit.cue(state, COINS);
  draw();
  assert.ok(clasp(pony, 'magnet').scale.x > 1);
  state.time += 0.6;
  pony.outfit.cue(state, COINS);
  draw();
  assert.equal(clasp(pony, 'magnet').scale.x, 1);
  pony.outfit.cue(state, trick);
  draw();
  clasp(pony, 'confetti');
});

void test('real hits open the pocket black hole once before Panic Flush and the last blow brings out the defibrillator', (t) => {
  const { pony, state, draw, step } = ponyRing(t);
  state.perks = ['blackhole', 'valve', 'flush', 'defib'];
  state.mods = modsFor(state.perks);
  state.pony.defib = true;
  draw();
  for (const id of ['blackhole', 'flush', 'defib'] as const) {
    state.step += 400;
    state.time = state.step / 120;
    marchingSheep(state, state.time - 0.3, 1);
    const events = step();
    assert.equal(events.filter((ev) => ev.type === 'hurt').length, 1);
    for (const ev of events) pony.outfit.cue(state, ev);
    draw();
    clasp(pony, id);
  }
  assert.equal(state.tally.hurts, 3);
  assert.equal(state.pony.hearts, 2);
});

void test('a scheduled echo, earned rampage and a fourth shop ticket put their own perks on the clasp', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = ['teapot', 'honey', 'aftershock', 'discount'];
  state.mods = modsFor(state.perks);
  draw();
  const check = (event: FuryEvent, id: PerkId) => {
    pony.outfit.cue(state, event);
    draw();
    clasp(pony, id);
    state.time += 2.1;
  };
  check({ type: 'rampage', on: true }, 'discount');
  check({ type: 'rampage', on: true }, 'teapot');
  const kick: FuryEvent = {
    type: 'kick',
    grade: 'perfect',
    side: 1,
    d: 92,
    y: 0,
  };
  state.meter.stretch = 1;
  check(kick, 'honey');
  const blast: FuryEvent = { type: 'blast', x: 150, y: 40, r: 64 };
  check(blast, 'honey');
  explode(state, -1, 150, 64);
  const ev = state.events.find((event) => event.type === 'blast');
  if (!ev) assert.fail('Missing blast');
  check(ev, 'aftershock');
  check(kick, 'aftershock');
  assert.equal(clasp(pony, 'aftershock').scale.x, 1);
  state.offer = ['bees', 'jury', 'molar', 'vows'];
  check({ type: 'phase', phase: 'pick' }, 'discount');
});

void test('an explosion can take the clasp from repeated coin drops while further drops leave its fuse visible', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = ['magnet', 'aftershock'];
  state.mods = modsFor(state.perks);
  draw();
  pony.outfit.cue(state, COINS);
  draw();
  clasp(pony, 'magnet');
  state.time += 2.1;
  pony.outfit.cue(state, COINS);
  explode(state, 1, 150, 64);
  for (const ev of state.events) pony.outfit.cue(state, ev);
  state.time += 0.06;
  pony.outfit.cue(state, COINS);
  draw();
  assert.ok(clasp(pony, 'aftershock').scale.x > 1.4);
});

void test('the Pressure Valve turns with AUTO charge and stays put while rage builds', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = ['valve'];
  state.meter.meter = 0;
  draw();
  const dial = clasp(pony, 'valve').getChildByLabel('plate');
  if (!dial) assert.fail('Missing pressure dial');
  const start = dial.rotation;
  state.meter.rage = 0.9;
  draw();
  assert.equal(dial.rotation, start);
  state.meter.meter = 0.5;
  draw();
  assert.ok(dial.rotation > start + 0.4);
});

void test('the saddle clears the belly and the pouch lifts on either kick before dropping to show a live charm', (t) => {
  for (const right of [false, true]) {
    const { pony, state, step, draw } = ponyRing(t);
    state.perks = ['coil', 'fridge', 'sheepish', 'heavy', 'magnet'];
    draw();
    const belt = pony.view.getChildByLabel('saddlebags', true);
    const saddle = pony.view.getChildByLabel('saddle', true);
    const pouch = belt?.getChildByLabel('leather');
    if (!belt || !pouch || !saddle) assert.fail('Missing saddle or pouch');
    assert.equal(saddle.y + saddle.height / 2, -18);
    assert.equal(belt.y + pouch.y + pouch.height / 2, 6);
    const coin = clasp(pony, 'magnet');
    step(right ? 'R' : 'L');
    draw();
    assert.deepEqual([belt.x, belt.y], [2, -10]);
    state.time += 0.6;
    draw();
    assert.deepEqual([belt.x, belt.y], [0, -8]);
    pony.outfit.cue(state, COINS);
    state.time += 0.06;
    draw();
    assert.equal(clasp(pony, 'magnet'), coin);
    assert.ok(belt.y > -5);
    assert.ok(coin.scale.x > 1.4);
  }
});
