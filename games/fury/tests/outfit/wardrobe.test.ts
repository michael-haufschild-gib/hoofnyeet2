import assert from 'node:assert/strict';
import test from 'node:test';
import { GADGETS, PERK_IDS, type PerkId } from '../../src/sim/types/perk-ids';
import { onFoot, outfitPages } from '../../src/content/outfit';
import { ponyRing } from '../rigs/pony-ring';
import type { PonyView } from '../../src/view/pony-view';

function attachment(pony: PonyView, id: PerkId) {
  const held = pony.view.getChildByLabel(id, true);
  if (!held) assert.fail('Missing ' + id);
  return held;
}

// Each charm occupies one 144 px cell. Follow its ink even when the hinge moves.
function charmPoint(
  holder: ReturnType<typeof attachment>,
  label: 'plate' | 'ring',
  row: number,
) {
  const part = holder.getChildByLabel(label);
  if (!part) assert.fail('Missing ' + label);
  const box = part.getLocalBounds();
  return part.toGlobal({
    x: box.minX + box.width / 2,
    y: box.minY + (box.height * row) / 144,
  });
}

void test('the winged heart swings from its gold link through both kicks and the tooth stays beside the bridle stud', (t) => {
  const { state, pony, step, draw } = ponyRing(t);
  state.perks = ['molar', 'cupid'];
  draw();
  const charm = attachment(pony, 'cupid');
  const tooth = attachment(pony, 'molar');
  const bridle = pony.view.getChildByLabel('headstall', true);
  if (!bridle) assert.fail('Missing bridle');
  const atRest = charm.rotation;
  let swing = 0;
  for (let i = 0; i < 48; i++) {
    if (i === 2 || i === 15) step(i === 2 ? 'L' : 'R');
    else step();
    draw();
    const link = charmPoint(charm, 'ring', 119);
    const clasp = charmPoint(charm, 'plate', 42);
    const stud = bridle.toGlobal({ x: -5, y: -12.75 });
    const enamel = charmPoint(tooth, 'plate', 46);
    assert.ok(
      Math.hypot(link.x - clasp.x, link.y - clasp.y) < 0.35,
      'open link at ' + i,
    );
    assert.ok(
      Math.hypot(stud.x - enamel.x, stud.y - enamel.y) < 8,
      'loose tooth at ' + i,
    );
    swing = Math.max(swing, Math.abs(charm.rotation - atRest));
  }
  assert.ok(swing > 0.25);
});

void test('selecting a single perk puts its working parts on a joint and drops the previous part on a fresh run', (t) => {
  const { pony, state, draw } = ponyRing(t);
  let last: PerkId | undefined;
  let tested = 0;
  for (const id of PERK_IDS) {
    if (onFoot(id)) continue;
    state.perks = [id];
    draw();
    const item = attachment(pony, id);
    const name = item.parent?.label;
    assert.ok(
      ['headstall', 'breeching', 'harness', 'broadside', 'girth'].includes(
        name ?? '',
      ),
      id,
    );
    assert.equal(item.visible, true, id);
    assert.equal(item.getChildByLabel('plate')?.visible, true, id);
    if (last) assert.equal(pony.view.getChildByLabel(last, true), null);
    last = id;
    tested++;
  }
  assert.equal(tested, 37);
  state.perks = [];
  draw();
  assert.equal(pony.view.getChildByLabel('wig', true), null);
});

void test('a held outfit travels with its old coat before the next level adds the tin of beans and its live nozzle', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = ['heavy', 'helmet', 'udder'];
  draw();
  const cap = attachment(pony, 'helmet');
  assert.equal(cap.parent?.parent?.label, 'fringe');
  assert.equal(cap.parent?.parent?.parent?.label, 'head');
  const belt = attachment(pony, 'udder');
  assert.equal(belt.parent?.parent?.label, 'torso');
  state.perks.push('beans');
  state.phase = 'travel';
  draw();
  assert.equal(cap, attachment(pony, 'helmet'));
  assert.equal(pony.view.getChildByLabel('beans', true), null);
  state.phase = 'intro';
  state.stop++;
  draw();
  const beans = attachment(pony, 'beans');
  assert.equal(beans.parent?.parent?.label, 'torso');
  assert.equal(beans.parent?.parent?.children.at(-1), beans.parent);
  assert.equal(beans.getChildByLabel('jet')?.visible, false);
  assert.equal(beans.getChildByLabel('muzzle')?.x, -15);
  assert.equal(cap.destroyed, true);
  assert.equal(belt.destroyed, true);
  const helmet = attachment(pony, 'helmet');
  state.stop += 6;
  draw();
  assert.equal(helmet, attachment(pony, 'helmet'));
  assert.equal(helmet.parent?.parent?.children.at(-1), helmet.parent);
  assert.equal(beans, attachment(pony, 'beans'));
});

void test('a new broadside releases its old carriage geometry and the last carriage retires with Buttercup', (t) => {
  const { pony, state, draw } = ponyRing(t);
  const carriage = () => {
    const rack = pony.view.getChildByLabel('broadside', true);
    if (!rack) assert.fail('Missing broadside');
    const rail = rack.getChildAt<PonyView['shadow']>(0);
    assert.equal(rail.label, 'carriage');
    return rail.context;
  };
  state.perks = ['cod', 'coil', 'honk'];
  draw();
  const first = carriage();
  assert.equal(first.instructions.length, 3);
  state.perks.push('frog');
  draw();
  const last = carriage();
  assert.equal(first.destroyed, true);
  assert.equal(last.destroyed, false);
  pony.view.destroy({ children: true });
  assert.equal(last.destroyed, true);
});

void test('the can rattles at the sound of a fart, spits fuel, then resets across a pair of missed frames', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = ['beans', 'beans', 'beans', 'frog'];
  draw();
  const tin = attachment(pony, 'beans');
  const frog = attachment(pony, 'frog');
  const jet = tin.getChildByLabel('jet');
  const nozzle = tin.getChildByLabel('muzzle');
  assert.deepEqual(
    tin.children.map((child) => child.label),
    ['muzzle', 'plate', 'jet'],
  );
  const start = tin.rotation;
  assert.equal(nozzle?.x, -15);
  for (const repeat of [false, true]) {
    if (repeat) pony.outfit.cue(state, { type: 'beans' });
    else
      pony.outfit.cue(state, {
        type: 'gadget',
        id: 'beans',
        side: -1,
        x: -93,
        delay: 0,
      });
    state.time += 0.06;
    draw();
    if (!jet) assert.fail('Missing flame');
    assert.equal(jet.visible, true);
    const bore = { x: 0, y: 0 };
    assert.equal(pony.outfit.muzzle('beans', tin, bore), true);
    assert.ok(Math.hypot(jet.x - bore.x, jet.y - bore.y) < 0.001);
    assert.ok(jet.scale.x < 0, 'flame tips must point out of the can');
    assert.ok(Math.abs(tin.rotation - start) > 0.08);
    assert.ok((nozzle?.x ?? -15) > -11);
    assert.equal(frog.scale.x, 1);
    state.time += 0.53;
    draw();
    assert.equal(tin.rotation, start);
    assert.equal(nozzle?.x, -15);
    assert.equal(jet?.visible, false);
  }
});

void test('all forty-seven upgrades and three of every machine fit one pony across every new coat and a change of direction', (t) => {
  const { pony, state, draw, step } = ponyRing(t);
  state.perks = [...PERK_IDS, ...GADGETS, ...GADGETS];
  draw();
  const pins = PERK_IDS.filter((id) => !onFoot(id)).map((id) =>
    attachment(pony, id),
  );
  assert.equal(pins.length, 37);
  assert.equal(new Set(pins).size, 37);
  const rear = attachment(pony, 'tailwind');
  assert.equal(rear.parent?.parent?.label, 'tail');
  for (let stop = 1; stop <= 14; stop++) {
    state.stop = stop;
    const left = stop % 2 === 0;
    const events = step(left ? 'L' : 'R');
    assert.equal(events.find((ev) => ev.type === 'kick')?.side, left ? -1 : 1);
    draw();
    assert.equal(pony.view.scale.x, left ? 1 : -1);
    for (const pin of pins) {
      assert.equal(pin.visible, true, pin.label);
      assert.equal(pony.view.getChildByLabel(pin.label, true), pin, pin.label);
    }
    for (let i = 0; i < 15; i++) step();
  }
});

void test('a pile of rank hats sits on the helmet and sinks with it when the first blow dents the steel', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.tally.style = 30;
  draw();
  const tower = pony.view.getChildByLabel('hats', true)?.children[0];
  if (!tower) assert.fail('Missing rank hats');
  assert.equal(tower.y, 0);
  state.perks = ['helmet', 'feather'];
  state.pony.helmet = true;
  draw();
  assert.equal(tower.y, -11);
  state.pony.helmet = false;
  draw();
  assert.ok(Math.abs(tower.y + 6.2) < 0.001);
  assert.ok(attachment(pony, 'feather').rotation < -0.45);
});

void test('a first play does not fetch costume pages and triple purchases share one set of joints', () => {
  assert.equal(outfitPages([]).size, 0);
  assert.deepEqual(
    [...outfitPages(['beans', 'beans', 'frog', 'rocket'])],
    ['sidecar', 'promotions'],
  );
  assert.deepEqual(
    [...outfitPages(['udder', 'salvage', 'teapot'])],
    ['saddlebag', 'tack'],
  );
  assert.deepEqual(
    [...outfitPages(['fridge', 'fridge', 'fridge'])],
    ['sidecar', 'coldcase', 'promotions'],
  );
  assert.deepEqual([...outfitPages(PERK_IDS)].sort(), [
    'bridle',
    'coldcase',
    'farrier',
    'saddlebag',
    'sidecar',
    'tack',
  ]);
});

void test('promoting the last gadget picked keeps one plate per gun and parks the coil clear of the wing', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = [
    'helmet',
    'vows',
    'honk',
    'frog',
    'cod',
    'fridge',
    'sheepish',
    'beans',
    'coil',
  ];
  for (let tier = 1; tier <= 3; tier++) {
    draw();
    const coil = attachment(pony, 'coil');
    const goose = attachment(pony, 'honk');
    assert.deepEqual([coil.x, coil.y], [-65, -75]);
    assert.deepEqual([goose.x, goose.y], [-61, -50]);
    assert.equal(
      coil.parent?.children.filter((c) => c.label === 'honk').length,
      1,
    );
    for (const id of GADGETS) {
      const gun = attachment(pony, id);
      assert.equal(
        gun.children.filter((c) => c.label === 'plate').length,
        1,
        id,
      );
      assert.equal(gun.getChildByLabel('round'), null, id);
    }
    if (tier < 3) state.perks.push(...GADGETS);
  }
});
