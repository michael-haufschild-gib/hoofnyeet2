import assert from 'node:assert/strict';
import test from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { GADGETS } from '../../src/sim/types/perk-ids';
import { Pin } from '../../src/view/outfit/pins';
import { ponyRing } from '../rigs/pony-ring';
import { theatre } from '../support/theatre';

void test('each machine promotion fits a distinct chrome or gold plate and the cannon brings its matching pilot', async (t) => {
  const art = theatre(t);
  const chrome = [...GADGETS, ...GADGETS];
  const gold = [...chrome, ...GADGETS];
  await art.prepareOutfit(gold);
  const order = [
    'honk',
    'coil',
    'beans',
    'fridge',
    'frog',
    'cod',
    'sheepish',
  ] as const;
  for (const [index, id] of order.entries()) {
    const silver = new Pin(id, art, chrome);
    const gilt = new Pin(id, art, gold);
    assert.equal(silver.part.texture, art.cutout('promotions', index));
    assert.equal(gilt.part.texture, art.cutout('promotions', index + 8));
    assert.notEqual(silver.part.texture, gilt.part.texture);
    if (id === 'sheepish') {
      assert.equal(
        silver.joint(8, 17, 'pilot').texture,
        art.cutout('promotions', 7),
      );
      assert.equal(
        gilt.joint(8, 17, 'pilot').texture,
        art.cutout('promotions', 15),
      );
    }
    silver.view.destroy({ children: true });
    gilt.view.destroy({ children: true });
  }
});

void test('a newly bought fridge waits until the free crew promotion to load its second shell', async (t) => {
  const art = theatre(t);
  const route = standardRoute();
  const path = '/arcade/cast/promotions.webp';
  await art.prepareStop(route, 8, ['fridge']);
  assert.equal(art.get(path).width, 1);
  await art.prepareStop(route, 9, ['fridge']);
  assert.equal(art.get(path).width, 2048);
  art.keepTrip(route, 10);
  assert.equal(art.get(path).width, 2048);
});

void test('sending frogs inside a fridge makes both riders jump on the same draw', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = ['fridge', 'frog'];
  draw();
  const fridge = pony.view.getChildByLabel('fridge', true);
  const frog = pony.view.getChildByLabel('frog', true);
  if (!fridge || !frog) assert.fail('Both crew members must be on board');
  const order = {
    type: 'gadget',
    id: 'fridge',
    x: 311,
    side: 1,
    delay: 0.2,
  } as const;
  pony.outfit.cue(state, order);
  draw();
  assert.ok(fridge.scale.x > 1);
  assert.equal(frog.scale.x, 1);
  pony.outfit.cue(state, { ...order, frogs: [-304, -340] });
  draw();
  assert.ok(frog.scale.x > 1);
  assert.equal(frog.scale.x, fridge.scale.x);
});
