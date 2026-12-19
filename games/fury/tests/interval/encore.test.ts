import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import { Acts } from '../../src/view/gear/acts';
import { curtainSolo } from '../../src/view/pony/encore';
import type { PonyRagdoll } from '../../src/view/pony/ragdoll';
import type { Show } from '../../src/view/show';
import { theatre } from '../support/theatre';

async function opera(t: TestContext, physics = true) {
  const art = theatre(t, 512, 512);
  await art.load('/arcade/bandwagon.webp');
  const layer = new Litter().view;
  layer.scale.set(0.68);
  layer.position.set(170, 430);
  const extras = new Acts(layer);
  const sounds: string[] = [];
  const landings: number[] = [];
  const show = {
    extras,
    art,
    stage: { fx: layer, shake: () => {} },
    gore: {
      giblets: () => {},
      spray: () => {},
      stain: (x: number) => landings.push(x),
    },
    cues: { play: (name: string) => sounds.push(name) },
  } as unknown as Show;
  const at = [-31, -70];
  const doll = { at, later: () => {} } as unknown as PonyRagdoll;
  const find = (name: string) => {
    const part = layer.getChildByLabel(name, true);
    if (!part) throw new Error('Missing ' + name);
    return part;
  };
  t.after(() => {
    extras.clear();
    layer.destroy({ children: true });
  });
  curtainSolo(show, physics ? doll : null);
  return { extras, layer, find, sounds, landings, at };
}

void test('the singer follows the falling torso until impact and releases each note from her moving mouth', async (t) => {
  const { extras, layer, find, at, sounds, landings } = await opera(t);
  extras.update(0.22);
  const singer = find('prima donna');
  assert.equal(singer.x, -31);
  assert.deepEqual(sounds, ['encore-diva']);
  assert.deepEqual(landings, []);
  at[0] = -78;
  extras.update(0.09);
  assert.equal(singer.x, -78);
  assert.deepEqual(landings, [-78]);
  assert.deepEqual(sounds, ['encore-diva', 'encore-glass']);
  at[0] = 124;
  let elapsed = 0.31;
  const places: number[] = [];
  for (let i = 0; i < 7; i++) {
    const release = 0.36 + i * 0.067;
    extras.update(release - elapsed + 1e-7);
    elapsed = release + 1e-7;
    const face = find('soprano');
    const note = find('aria ' + i);
    const lip = layer.toLocal({ x: 2, y: 50 }, face);
    assert.ok(Math.hypot(lip.x - note.x, lip.y - note.y) < 0.01);
    places.push(lip.y);
    assert.equal(singer.x, -78);
  }
  assert.ok(Math.max(...places) - Math.min(...places) > 9);
  const hand = find('conducting');
  extras.update(1.1);
  assert.equal(hand.destroyed, true);
  assert.equal(layer.children.length, 0);
  assert.equal(landings.length, 1);
});

void test('an encore without physics still lands and cancelling during the inhale leaves no delayed notes', async (t) => {
  const { extras, layer, landings, sounds } = await opera(t, false);
  extras.update(0.33);
  assert.deepEqual(landings, [0]);
  extras.clear();
  extras.update(1.4);
  assert.deepEqual(sounds, ['encore-diva', 'encore-glass']);
  assert.equal(layer.children.length, 0);
});
