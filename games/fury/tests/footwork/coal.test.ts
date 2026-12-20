import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import { CoalShow } from '../../src/view/footwork/coal';
import { costumePath } from '../../src/view/players/program';
import type { paintGrid } from '../../src/view/scenery/paint-grid';
import { theatre } from '../support/theatre';

const strike = commandShow('LRXLL.RX').strikes[0];
if (!strike) throw new Error('No barbecue contact');
const IGNITE = strike.tick * STEP;

async function barbecue(t: TestContext) {
  const art = theatre(t, 576, 432);
  for (const page of ['bunker', 'rotisserie', 'napalm'] as const)
    await art.load(costumePath(page));
  const show = new CoalShow(art);
  const draw = (age: number) => show.draw(age, 320, 341);
  const find = (name: string, root = show.view) => {
    const node = root.getChildByLabel(name, true);
    if (!node) throw new Error('Missing ' + name);
    return node;
  };
  const burning = () =>
    show.view
      .getChildrenByLabel('scorched guest', true)
      .filter((p) => p.visible);
  t.after(() => show.dispose());
  return { art, show, draw, find, burning };
}

void test('the barbecue ignites at the real last strike on both lanes and holds the coal through a late frame', async (t) => {
  const { art, show, draw, find, burning } = await barbecue(t);
  const portrait = art.cutout('rotisserie', 1);
  show.start(-1);
  show.hit(57, 255, 68, portrait);
  show.hit(257, 246, 59, undefined);
  draw(IGNITE - STEP);
  assert.equal(burning().length, 0);
  draw(IGNITE);
  const [l, r] = burning();
  if (!l || !r) throw new Error('Expected both contacts');
  assert.deepEqual([l.x, l.y, r.x, r.y], [57, 255, 257, 246]);
  const shell = l.children.find(
    (child): child is ReturnType<typeof paintGrid> =>
      'geometry' in child && child.label === 'cracked coal',
  );
  if (!shell) throw new Error('Missing coal skin');
  assert.equal(shell.texture, portrait);
  assert.equal(find('inferno', l).visible, true);
  draw(IGNITE + 0.63);
  assert.equal(find('inferno', l).visible, false);
  assert.equal(find('magma seams', l).visible, true);
  const held = shell.geometry.positions.slice();
  draw(IGNITE + 0.72);
  assert.deepEqual(shell.geometry.positions, held);
  draw(IGNITE + 1.14);
  assert.notDeepEqual(shell.geometry.positions, held);
  const fall = shell.geometry.positions.slice();
  draw(IGNITE + 1.14);
  assert.deepEqual(shell.geometry.positions, fall);
  assert.equal(draw(IGNITE + 1.76), false);
  assert.equal(show.view.visible, false);
});

void test('practice brings eight volunteers and a live miss leaves just the unlucky cook under his halo', async (t) => {
  const { show, draw, find, burning } = await barbecue(t);
  show.start(1, true);
  draw(0.53);
  assert.equal(find('chilli grenade').visible, true);
  draw(IGNITE);
  assert.equal(burning().length, 8);
  assert.equal(find('blackened boar').visible, true);
  draw(IGNITE + 1.16);
  assert.equal(find('flying spare rib').visible, true);
  show.start(-1);
  draw(IGNITE + 0.51);
  assert.equal(burning().length, 0);
  assert.equal(find('flying spare rib').visible, false);
});

void test('a paused draw keeps both jets and every flame facing the same way on either opening', async (t) => {
  const { show, draw } = await barbecue(t);
  const facing = () =>
    ['double exhaust', 'backdraft'].flatMap((label) =>
      show.view
        .getChildrenByLabel(label, true)
        .filter((node) => node.visible)
        .map((node) => node.scale.x),
    );
  for (const side of [-1, 1] as const) {
    show.start(side, true);
    draw(IGNITE + 0.042);
    const first = facing();
    assert.equal(first.length, 12);
    draw(IGNITE + 0.042);
    assert.deepEqual(facing(), first);
  }
});

void test('a crowded live strike reuses sixteen seats, releases its borrowers on restart and destroys geometry once', async (t) => {
  const { art, show, draw, burning } = await barbecue(t);
  const picture = art.cutout('napalm', 9);
  show.start(1);
  for (let i = 0; i < 93; i++) show.hit(74 + 11 * (i % 15), 241, 60, picture);
  draw(IGNITE + 0.59);
  const guests = burning();
  assert.equal(guests.length, 16);
  const skin = guests[0]?.children.find(
    (part): part is ReturnType<typeof paintGrid> =>
      'geometry' in part && part.label === 'cracked coal',
  );
  if (!skin) throw new Error('No shattered texture');
  const buffer = skin.geometry.getBuffer('aPosition');
  const where = guests[0]?.position.clone();
  show.draw(IGNITE + 0.59, 640, 682);
  assert.equal(guests[0]?.x, 2 * (where?.x ?? 0));
  assert.equal(guests[0]?.y, 2 * (where?.y ?? 0));
  show.start(-1);
  assert.equal(skin.texture, art.cutout('bunker', 6));
  show.hit(112, 239, 71, picture);
  draw(IGNITE + 0.61);
  assert.equal(burning()[0], guests[0]);
  assert.equal(burning().length, 1);
  show.dispose();
  assert.equal(buffer.destroyed, true);
  assert.equal(picture.destroyed, false);
});

void test('an actual impact replaces the practice stand-ins while preserving that exact position', async (t) => {
  const { show, burning, draw } = await barbecue(t);
  show.start(1, true);
  draw(IGNITE - STEP);
  assert.equal(burning().length, 8);
  show.hit(135, 198, 55, undefined);
  draw(IGNITE);
  assert.equal(burning().length, 1);
  assert.equal(burning()[0]?.x, 135);
});

void test('the boar hooks the safety ring with one trotter until release from either side', async (t) => {
  const { show, draw, find } = await barbecue(t);
  for (const side of [-1, 1] as const) {
    show.start(side, true);
    for (const p of [0.2, 0.26, 0.305]) {
      draw(IGNITE * p);
      const grip = find('ring hoof').toGlobal({ x: 0, y: 100 });
      const pin = find('safety ring').toGlobal({ x: 0, y: 0 });
      assert.ok(Math.hypot(grip.x - pin.x, grip.y - pin.y) < 0.001);
    }
  }
});

void test('a shallow practice crop keeps the chef and his fiery halo inside the playable box', async (t) => {
  const { show, find } = await barbecue(t);
  show.start(-1, true);
  for (const [age, node] of [
    [0.02 * IGNITE, find('glutton')],
    [IGNITE + 0.21, find('inferno', find('blackened boar'))],
    [IGNITE + 1.16, find('halo')],
    [IGNITE + 1.34, find('halo')],
  ] as const) {
    show.draw(age, 272, 152);
    const bounds = node.getBounds();
    assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 152, node.label);
  }
});

void test('a surviving boss singes at the real impact without leaving a coal carcass, then the same seat can crumble', async (t) => {
  const { art, show, draw, find, burning } = await barbecue(t);
  const portrait = art.cutout('napalm', 4);
  show.start(1);
  show.hit(88, 229, 105, undefined);
  show.hit(257, 223, 63, portrait);
  draw(IGNITE);
  const [glance, corpse] = burning();
  if (!glance || !corpse) assert.fail('Expected both real impacts');
  assert.equal(find('cracked coal', glance).visible, false);
  assert.equal(find('inferno', glance).visible, true);
  assert.equal(find('cracked coal', corpse).visible, true);
  draw(IGNITE + 0.12);
  assert.deepEqual([glance.x, glance.y], [88, 229]);
  assert.equal(find('magma seams', glance).visible, true);
  draw(IGNITE + 0.32);
  assert.equal(glance.visible, false);
  assert.equal(corpse.visible, true);
  show.start(-1);
  show.hit(88, 229, 105, portrait);
  draw(IGNITE + 0.68);
  assert.equal(burning()[0], glance);
  assert.equal(find('cracked coal', glance).visible, true);
  assert.equal(find('magma seams', glance).visible, true);
  assert.equal(find('inferno', glance).visible, false);
});

void test('the barbecue rib lifts out of the falling shorts and clears the scoreboard through its second wing stroke', async (t) => {
  const { show, find } = await barbecue(t);
  const shorts = find('insurance');
  const rib = find('flying spare rib');
  const halo = find('halo');
  for (const side of [-1, 1] as const) {
    show.start(side);
    for (const [width, height] of [
      [320, 336],
      [320, 398],
      [568, 320],
    ] as const) {
      show.draw(IGNITE + 0.89, width, height);
      assert.equal(rib.visible, true);
      const origin = shorts.getGlobalPosition();
      const here = rib.getGlobalPosition();
      assert.ok(Math.hypot(origin.x - here.x, origin.y - here.y) < 0.001);
      for (const delay of [1.25, 1.32, 1.47]) {
        show.draw(IGNITE + delay, width, height);
        const crown = halo.getGlobalPosition();
        assert.ok(crown.y > (width > height ? 65 : 89));
        assert.ok(origin.y - rib.getGlobalPosition().y > 15);
        assert.ok(shorts.getGlobalPosition().y > origin.y + 65);
        assert.ok(
          halo.getGlobalPosition().y <
            find('scream').getGlobalPosition().y - 33,
        );
      }
    }
  }
});

void test('one pair of wings bursts from the shorts before a linked POWER can replace the cook, then carries the rib', async (t) => {
  const { show, find, draw } = await barbecue(t);
  const shorts = find('insurance');
  const rib = find('flying spare rib');
  const feathers = show.view.getChildrenByLabel('rib wing', true);
  assert.equal(feathers.length, 2);
  for (const side of [-1, 1] as const) {
    show.start(side);
    draw(IGNITE);
    for (const wing of feathers)
      assert.equal(wing.visible && wing.parent?.visible, false);
    draw(IGNITE + 27 * STEP);
    const opening = feathers.map((wing) => wing.rotation);
    for (const tick of [27, 34, 45, 52, 107, 129, 145]) {
      draw(IGNITE + tick * STEP);
      const flying = tick >= 107;
      assert.equal(rib.visible, flying);
      for (const [i, wing] of feathers.entries()) {
        assert.equal(wing.visible && wing.parent?.visible, true);
        const owner = flying ? rib : shorts;
        const hook = wing.getGlobalPosition();
        const pin = owner.getGlobalPosition();
        assert.equal(Math.sign(hook.x - pin.x), i ? side : -side);
        assert.ok(Math.hypot(hook.x - pin.x, hook.y - pin.y) < 34);
        assert.ok(wing.getBounds().width > 42);
        if (tick === 45) assert.notEqual(wing.rotation, opening[i]);
      }
    }
  }
});

void test('the spare rib clears a portrait Scissor Kick on its last wingbeat and keeps flying off a wide stage', async (t) => {
  const { show, find } = await barbecue(t);
  for (const side of [-1, 1] as const) {
    show.start(side);
    show.draw(IGNITE + 145 * STEP, 320, 398);
    const face = find('scream');
    assert.ok(face.getBounds().minX > 20 && face.getBounds().maxX < 300);
    show.draw(IGNITE + 169 * STEP, 320, 398);
    const bounds = find('flying spare rib').getBounds();
    assert.ok(side === -1 ? bounds.minX > 320 : bounds.maxX < 0);
    show.draw(IGNITE + 180 * STEP, 2048, 576);
    const wing = find('rib wing').getBounds();
    assert.ok(side === -1 ? wing.minX > 2048 : wing.maxX < 0);
  }
});
