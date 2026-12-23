import assert from 'node:assert/strict';
import test from 'node:test';
import { modsFor } from '../../src/sim/gear/perks';
import { STEP } from '../../src/sim/tuning';
import type { PerkId } from '../../src/sim/types/perk-ids';
import type { PonyView } from '../../src/view/pony-view';
import { marchingSheep } from '../combat/entrants';
import { ponyRing } from '../rigs/pony-ring';
import { shoeTip } from '../rigs/shoe-tip';

const SHOES = ['heavy', 'pinball', 'rubber', 'trifle'] as const;
const EXTRAS = [
  'spikes',
  'long',
  'spring',
  'beater',
  'lucky',
  'dynamite',
] as const;
const LEGS = ['backLeg2', 'backLeg1', 'frontLeg2', 'frontLeg1'] as const;
type Limb = (typeof LEGS)[number];

function leg(pony: PonyView, name: Limb) {
  const limb = pony.view.getChildByLabel(pony.rig.id)?.getChildByLabel(name);
  if (!limb) throw new Error('Missing leg ' + name);
  return limb;
}

function fitted(pony: PonyView) {
  return LEGS.map((name) => {
    const gear = leg(pony, name).getChildByLabel('pony:farrier');
    return gear?.children.map((child) => child.label) ?? [];
  });
}

function part(pony: PonyView, name: Limb, id: PerkId | 'drip' | 'spark') {
  const gear = leg(pony, name).getChildByLabel('pony:farrier');
  const item = gear?.getChildByLabel(id, true);
  if (!item) throw new Error('Missing ' + id + ' on ' + name);
  return item;
}

/** Project the painted row of the atlas, independent of where the sprite puts its origin. */
function paintedSole(piece: ReturnType<typeof part>, row: number) {
  const anchor = Object(Reflect.get(piece, 'anchor'));
  const x = Number(Reflect.get(anchor, 'x'));
  const y = Number(Reflect.get(anchor, 'y'));
  return piece.toGlobal({
    x: ((0.5 - x) * piece.width) / piece.scale.x,
    y: ((row / 144 - y) * piece.height) / piece.scale.y,
  });
}

void test('each leg upgrade on its own adds only the purchased pieces and a bare restart removes them', (t) => {
  const { pony, state, draw } = ponyRing(t);
  for (const id of [...SHOES, ...EXTRAS]) {
    state.perks = [id];
    draw();
    const pieces = fitted(pony).flat().sort();
    let expected = [id];
    if (id === 'trifle') {
      assert.deepEqual(pieces, ['drip', 'trifle', 'trifle']);
      continue;
    }
    if (
      id === 'spikes' ||
      id === 'heavy' ||
      id === 'pinball' ||
      id === 'rubber'
    )
      expected = [id, id];
    assert.deepEqual(pieces, expected);
  }
  state.perks = [];
  draw();
  assert.deepEqual(fitted(pony), [[], [], [], []]);
  assert.equal(leg(pony, 'backLeg2').children.at(-1)?.label, 'pony:shin');
});

void test('buying all ten upgrades keeps both lead shoes and shows jelly under the front laces in every coat', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  for (const id of [...EXTRAS, ...SHOES].reverse()) {
    state.perks.push(id);
    draw();
    for (const owned of state.perks)
      assert.ok(fitted(pony).flat().includes(owned));
  }
  const heavy = part(pony, 'backLeg2', 'heavy');
  for (const stop of [0, 3, 6, 9]) {
    state.stop = stop;
    step();
    pony.strike(-1, -220, -112, state.time);
    draw();
    assert.deepEqual(fitted(pony), [
      ['long', 'heavy', 'spikes', 'dynamite', 'beater'],
      ['heavy', 'spikes'],
      ['spring', 'trifle', 'pinball', 'drip', 'lucky'],
      ['rubber'],
    ]);
    assert.equal(heavy, part(pony, 'backLeg2', 'heavy'));
    assert.equal(
      leg(pony, 'backLeg2').getChildByLabel('pony:shin')?.visible,
      true,
    );
    for (const name of LEGS) {
      const limb = leg(pony, name);
      assert.equal(limb.children.at(-1)?.label, 'pony:farrier');
      const straight = limb.getChildByLabel('straightLeg')?.visible;
      const bent = limb.getChildByLabel('bentLeg')?.visible;
      assert.equal(Number(straight) + Number(bent), 1);
    }
  }
});

void test('a turning split keeps the shoe centres and stud tips on moving targets through reach and bent recovery', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  state.perks = [...SHOES, ...EXTRAS];
  marchingSheep(state, STEP, 1);
  marchingSheep(state, STEP, -1);
  step('L', 'R');
  const start = state.time;
  let soleError = 0;
  let studError = 0;
  const shapes = new Set<string>();
  const faces = new Set<number>();
  for (let tick = 0; tick <= 38; tick++) {
    if (tick === 20) step('L');
    else if (tick) step();
    if (tick <= 6) {
      pony.strike(-1, -73, -43 - tick, start);
      pony.strike(1, 278 - 4 * tick, -123, start);
    }
    draw();
    faces.add(pony.view.scale.x);
    for (const side of [-1, 1] as const) {
      const name = side === pony.view.scale.x ? 'backLeg1' : 'backLeg2';
      const tip = shoeTip(pony, side);
      const shoe = paintedSole(part(pony, name, 'heavy'), 124);
      const studs = paintedSole(part(pony, name, 'spikes'), 96);
      const brace = shoeTip(pony, side, true);
      const front =
        side === pony.view.scale.x
          ? paintedSole(part(pony, 'frontLeg2', 'pinball'), 114)
          : paintedSole(part(pony, 'frontLeg1', 'rubber'), 129);
      const straight = leg(pony, name).getChildByLabel('straightLeg')?.visible;
      shapes.add(straight ? 'straight' : 'bent');
      soleError = Math.max(
        soleError,
        Math.hypot(shoe.x - tip.x, shoe.y - tip.y),
        Math.hypot(front.x - brace.x, front.y - brace.y),
      );
      studError = Math.max(
        studError,
        Math.hypot(studs.x - tip.x, studs.y - tip.y),
      );
      if (tick <= 6) {
        assert.equal(Math.round(shoe.x), side === -1 ? -73 : 278 - 4 * tick);
        assert.equal(Math.round(shoe.y), side === -1 ? -43 - tick : -123);
      }
    }
  }
  assert.deepEqual([...faces], [-1, 1]);
  assert.deepEqual([...shapes], ['straight', 'bent']);
  assert.ok(soleError < 1e-6);
  assert.ok(studError < 2);
});

void test('a perfect hoof compresses jelly and springs, swings the whisk, then leaves them still under a shield', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  state.perks = ['trifle', 'spring', 'beater', 'lucky', 'dynamite'];
  draw();
  const shoe = part(pony, 'backLeg2', 'trifle');
  const coil = part(pony, 'backLeg2', 'spring');
  const whisk = part(pony, 'backLeg2', 'beater');
  const spark = part(pony, 'backLeg2', 'spark');
  const charm = part(pony, 'frontLeg2', 'lucky');
  const local = () => [
    shoe.width,
    shoe.height,
    coil.height,
    whisk.rotation,
    spark.rotation,
    charm.rotation,
  ];
  const before = local();
  marchingSheep(state, STEP, 1);
  step('R');
  draw();
  assert.equal(state.pony.lastKick.grade, 'perfect');
  assert.ok(shoe.height < 24 && shoe.width > 35);
  assert.ok(coil.height < 18);
  assert.ok(whisk.rotation > 1.4 && spark.rotation > 0.9);
  assert.ok(charm.rotation > 0);
  state.pony.invuln = state.time + 1;
  for (let tick = 1; tick <= 38; tick++) {
    step();
    draw();
    if (tick === 11) {
      assert.ok(whisk.rotation < 1);
      assert.ok(coil.height > 23);
    }
  }
  assert.deepEqual(local(), before);
  assert.equal(pony.view.alpha, 1);
});

void test('the jelly drop swings from the rolled rim as each boot squashes and turns', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  const feet = ['backLeg2', 'frontLeg2', 'frontLeg1', 'frontLeg2'] as const;
  for (const [index, legName] of feet.entries()) {
    state.perks = ['trifle', ...SHOES.slice(0, index)];
    draw();
    const boot = part(pony, legName, 'trifle');
    const drip = part(pony, legName, 'drip');
    const rest = drip.rotation;
    let arc = 0;
    for (let i = 0; i < 40; i++) {
      if (i === 2 || i === 17) step(i === 2 ? 'L' : 'R');
      else step();
      draw();
      const rim = boot.toLocal(drip.getGlobalPosition());
      const box = boot.getLocalBounds();
      const x = (144 * (rim.x - box.minX)) / box.width;
      const y = (144 * (rim.y - box.minY)) / box.height;
      assert.ok(y > 23 && y < 36, 'off the rim on ' + legName);
      assert.ok(index < 2 ? x > 80 && x < 91 : x > 8 && x < 21);
      arc = Math.max(arc, Math.abs(drip.rotation - rest));
    }
    assert.ok(arc > 0.5);
  }
});

void test('dynamite burns down one step per kill and gets a fresh fuse on the blast', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = ['dynamite'];
  state.mods = modsFor(state.perks);
  const wick = [];
  for (let kills = 0; kills <= 8; kills++) {
    state.tally.kills = kills;
    draw();
    wick.push(part(pony, 'backLeg2', 'spark').x);
  }
  assert.deepEqual(wick, [-16, -15, -14, -13, -12, -11, -10, -9, -16]);
});
