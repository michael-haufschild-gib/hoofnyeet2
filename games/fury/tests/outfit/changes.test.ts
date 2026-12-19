import assert from 'node:assert/strict';
import test from 'node:test';
import { createFury } from '../../src/sim/sim';
import { Loadout } from '../../src/view/gear/loadout';
import { fitLayout } from '../../src/view/stage';
import { ponyRing } from '../rigs/pony-ring';
import { theatre } from '../support/theatre';

void test('a reused perk row replaces icons of equal count and forgets the retired machine mid-jump', async (t) => {
  const art = theatre(t);
  const layout = fitLayout({
    width: 1280,
    height: 720,
    safe: { top: 0, bottom: 0, left: 0, right: 0 },
    dpr: 2,
  });
  const [beans, honk, coil, frog] = await Promise.all(
    ['beans', 'honk', 'coil', 'frog'].map((id) =>
      art.load('/arcade/gear/' + id + '.webp'),
    ),
  );
  const s = createFury({ seed: 11 });
  const row = new Loadout(art);
  t.after(() => row.view.destroy({ children: true }));
  const icons = () => {
    row.update(s, layout, 0);
    return row.view.children
      .filter((child) => child.visible && 'texture' in child)
      .sort((a, b) => a.x - b.x)
      .map((child) => ('texture' in child ? child.texture : null));
  };
  s.perks = ['beans', 'honk', 'honk'];
  assert.deepEqual(icons(), [honk, beans]);
  row.pop('honk');
  s.perks = ['coil', 'frog', 'beans'];
  assert.deepEqual(icons(), [beans, frog, coil]);
  assert.equal(row.popping('honk'), false);
  row.pop('frog');
  s.perks.reverse();
  assert.deepEqual(icons(), [coil, frog, beans]);
  assert.equal(row.popping('frog'), true);
  s.phase = 'boss';
  s.perks.splice(1, 1, 'coil');
  row.update(s, layout, 0);
  assert.equal(row.view.visible, false);
  assert.equal(row.popping('frog'), false);
  s.phase = 'clear';
  assert.deepEqual(icons(), [coil, beans]);
  s.perks.length = 0;
  assert.deepEqual(icons(), []);
});

void test('an equal-length edit refits the shoes and rack after travel and leaves no old muzzle behind', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = ['heavy', 'helmet', 'beans', 'beans'];
  draw();
  const old = pony.view.getChildByLabel('beans', true);
  if (!old) assert.fail('Missing can');
  const muzzle = { x: 0, y: 0 };
  assert.equal(pony.outfit.muzzle('beans', pony.view, muzzle), true);
  state.perks.splice(0, 4, 'rubber', 'feather', 'honk', 'coil');
  state.phase = 'travel';
  draw();
  assert.equal(pony.view.getChildByLabel('beans', true), old);
  state.phase = 'intro';
  draw();
  assert.equal(old.destroyed, true);
  assert.equal(pony.outfit.muzzle('beans', pony.view, muzzle), false);
  assert.equal(pony.outfit.muzzle('coil', pony.view, muzzle), true);
  for (const name of ['helmet', 'heavy', 'beans'])
    assert.equal(pony.view.getChildByLabel(name, true), null);
  for (const name of ['feather', 'honk', 'coil'])
    assert.equal(pony.view.getChildrenByLabel(name, true).length, 1);
  assert.equal(pony.view.getChildrenByLabel('rubber', true).length, 2);
});

void test('copying an identical inventory preserves the same loaded coil and its recoil', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = ['coil', 'honk', 'coil'];
  draw();
  const coil = pony.view.getChildByLabel('coil', true);
  if (!coil) assert.fail('Missing coil');
  pony.outfit.cue(state, {
    type: 'gadget',
    id: 'coil',
    side: 1,
    x: 120,
    delay: 0,
  });
  state.time += 0.06;
  draw();
  const loaded = coil.scale.y;
  assert.ok(loaded > 1.5);
  state.perks = state.perks.slice();
  draw();
  assert.equal(coil.destroyed, false);
  assert.equal(pony.view.getChildByLabel('coil', true), coil);
  assert.equal(coil.scale.y, loaded);
});
