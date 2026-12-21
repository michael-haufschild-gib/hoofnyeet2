import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import type { paintGrid } from '../../src/view/scenery/paint-grid';
import {
  frameReturnVenue,
  rollReturnVenue,
} from '../../src/view/scenery/venues/framing';
import { ReturnVenue } from '../../src/view/scenery/venues/venues';

type Grid = ReturnType<typeof paintGrid>;

function fixture(t: TestContext, level: number) {
  const paper = bitmapTexture(new FakeBitmap(684, 456), 'return visit');
  const width =
    level === 15 ? 888 : level === 27 ? 512 : level === 16 ? 576 : 192;
  const height =
    level === 15 ? 584 : level === 27 ? 288 : level === 16 ? 432 : 192;
  const props = bitmapTexture(new FakeBitmap(width, height), 'moving parts');
  const act = new ReturnVenue(level, paper, props);
  t.after(() => {
    if (!act.view.destroyed) act.view.destroy({ children: true });
    props.destroy(true);
    paper.destroy(true);
  });
  function pick(label: Parameters<typeof paintGrid>[1], index = 0) {
    const parts = act.view.children.filter(
      (p): p is Grid => 'geometry' in p && p.label === label,
    );
    const mesh = parts.at(index);
    if (!mesh) throw new Error('Missing ' + label);
    return mesh;
  }
  return { paper, props, act, pick };
}

function centre(p: Float32Array, i: number) {
  return ((p[i] ?? 0) + (p[i + 6] ?? 0)) * 0.5;
}

void test('the new paintings hold their own focal point on phone and fill the widest stage', () => {
  const phone = frameReturnVenue(13, 390, 408, 294);
  if (!phone) throw new Error('Missing hearse');
  const focus = 195 + phone.pan + (1040 / 1368 - 0.5) * phone.span;
  assert.ok(Math.abs(focus - 249.6) < 0.01);
  const wide = frameReturnVenue(25, 1800, 342, 179);
  if (!wide) throw new Error('Missing barn');
  assert.equal(wide.span, 1872);
  assert.equal(wide.pan, 0);
  assert.equal(frameReturnVenue(1, 390, 408, 294), null);
});

void test('the hearse stays painted through travel then seats a ghost behind two closing doors', (t) => {
  const { act, pick } = fixture(t, 13);
  act.frame(0.68, 3, 0.675, 0.72);
  assert.equal(act.view.visible, false);
  act.frame(0.85, 3, 0.675, 0.72);
  assert.ok(Math.abs(act.view.alpha - 0.5) < 0.0001);
  const doors = pick('coach', -1).geometry.positions;
  assert.ok((doors[8] ?? 0) - (doors[2] ?? 0) > 66);
  act.frame(1.98, 3, 0.675, 0);
  assert.ok(pick('passenger').y < 506);
  act.frame(3.28, 3, 0.675, 0);
  assert.ok(Math.abs((doors[8] ?? 0) - (doors[2] ?? 0)) < 1);
  assert.equal(pick('passenger').visible, false);
});

void test('the icing chapel bites after the fruit reaches the steps and spits seeds into the air', (t) => {
  const { act, pick } = fixture(t, 14);
  const gate = pick('molars').geometry.positions;
  const front = 2 * (8 * 21 + 10) + 1;
  act.frame(3.28, 3, 0.668, 0);
  assert.equal(pick('treat').geometry.positions[48], 848);
  assert.equal(pick('crumbs').visible, false);
  const open = gate[front] ?? 0;
  act.frame(3.67, 3, 0.668, 0);
  assert.ok((gate[front] ?? 0) - open > 39);
  assert.equal(pick('crumbs').visible, true);
});

void test('the open coffin reverses at the jam and nearby cars keep their floors below their roofs', (t) => {
  const { act, pick } = fixture(t, 15);
  const wheel = pick('wheel').geometry.positions;
  const first = wheel.length - 9 * 48;
  const lid = first + 48 + 16;
  act.frame(0.97, 3, 0.68, 0);
  const before = centre(wheel, lid);
  act.frame(1.49, 3, 0.68, 0);
  assert.ok(centre(wheel, lid) > before + 9);
  for (const time of [0, 1.1, 3.93, 7.86, 11.79, 15.72]) {
    act.frame(time, 3, 0.68, 0);
    assert.ok((wheel[first + 21] ?? 0) > (wheel[first + 17] ?? 0) + 98);
  }
  act.frame(4, 3, 0.55, 0);
  assert.equal(act.view.visible, false);
});

void test('the orange toe tag swings through the chain axis as the glacier sheds ice', (t) => {
  const { act, pick } = fixture(t, 16);
  const brass = pick('tag', -2).geometry.positions;
  act.frame(1.78, 3, 0.699, 0);
  assert.ok((brass[20] ?? 0) > 870);
  assert.equal(pick('spray').visible, false);
  act.frame(2.31, 3, 0.699, 0);
  assert.ok((brass[20] ?? 0) < 825);
  assert.equal(pick('spray').visible, true);
});

void test('the barn lays a kicking egg then the hay bale hides it after the rebound', (t) => {
  const { act, pick } = fixture(t, 25);
  const egg = pick('passenger');
  act.frame(1, 3, 0.756, 0);
  assert.equal(egg.visible, false);
  act.frame(2.54, 3, 0.756, 0);
  assert.equal(egg.visible, true);
  assert.equal(egg.y, 616);
  act.frame(3.01, 3, 0.756, 0);
  assert.ok(egg.x < 741 && egg.y < 570);
  act.frame(3.91, 3, 0.756, 0);
  assert.equal(egg.visible, false);
});

void test('the cream drop reaches the first three bowls on both quality tiers without extra spray on mobile', (t) => {
  const { act, pick } = fixture(t, 26);
  const drop = pick('cream', -1).geometry.positions;
  for (const tier of [0, 3]) {
    const stops = [793, 870, 935];
    for (const [index, x] of stops.entries()) {
      act.frame(2.21 + 0.54 * index, tier, 0.729, 0);
      assert.ok(Math.abs((drop[48] ?? 0) - x) < 0.01);
      assert.equal(pick('spindrift').visible, tier === 0);
    }
  }
});

void test('the crane loses its first catch then releases the next over the payout tube', (t) => {
  const { act, pick, paper, props } = fixture(t, 27);
  const arm = pick('claw');
  const p = arm.geometry.positions;
  act.frame(2, 3, 0.691, 0);
  assert.ok(Math.abs(centre(p, 49) - 432) < 2);
  act.frame(2.44, 3, 0.691, 0);
  assert.ok(Math.abs(centre(p, 49) - 487) < 2);
  act.frame(4.93, 3, 0.691, 0);
  assert.ok(Math.abs(centre(p, 48) - 995) < 2);
  act.frame(5.97, 3, 0.691, 0);
  assert.ok(Math.abs(centre(p, 96) - 978) < 1);
  assert.equal(arm.geometry.batchMode, 'batch');
  act.view.destroy({ children: true });
  assert.equal(props.destroyed, false);
  assert.equal(paper.destroyed, false);
});

void test('the air mail propeller stays on the moving nose when travel rewinds to the same frame', (t) => {
  const { act, pick } = fixture(t, 28);
  const hull = pick('mail', 1).geometry.positions;
  const blades = pick('mail', 2).geometry.positions;
  act.frame(2.13, 0, 0.69, 0);
  const first = blades.slice();
  act.frame(9.58, 3, 0.69, 0);
  act.frame(2.13, 3, 0.69, 0);
  assert.deepEqual(blades, first);
  for (const axis of [0, 1]) {
    const nose = hull[(8 * 27 + 21) * 2 + axis] ?? 0;
    const screw = ((blades[axis] ?? 0) + (blades[axis + 12] ?? 0)) / 2;
    assert.ok(Math.abs(nose - screw) < 0.001);
  }
});

void test('the coffin wheel ignores early kicks and a repeated wreck cannot reset a jammed drive', (t) => {
  const front = fixture(t, 15);
  const reflection = fixture(t, 15);
  reflection.act.view.scale.x *= -1;
  front.act.kick(0.38, 1);
  for (const { act } of [front, reflection]) {
    act.wreck(2.41);
    act.kick(2.92, -1);
    act.kick(2.96, 1);
  }
  front.act.frame(3.27, 3, 0.68, 0);
  front.act.wreck(4.16);
  front.act.frame(6.67, 0, 0.68, 0);
  reflection.act.frame(6.67, 3, 0.68, 0);
  assert.deepEqual(
    front.pick('wheel').geometry.positions,
    reflection.pick('wheel').geometry.positions,
  );
});

void test('a simultaneous pair advances the jammed cream two shells and the last shell sends it back', (t) => {
  const { act, pick } = fixture(t, 26);
  const drop = pick('cream', -1).geometry.positions;
  act.wreck(0.91);
  act.frame(1.5, 3, 0.729, 0);
  assert.equal(drop[48], 793);
  act.kick(1.8, -1);
  act.kick(1.8, 1);
  act.frame(2.3, 3, 0.729, 0);
  assert.equal(drop[48], 935);
  for (let j = 0; j < 4; j++) act.kick(2.5 + j * 0.3, 1);
  act.frame(4, 3, 0.729, 0);
  assert.ok(Math.abs((drop[48] ?? 0) - 1249) < 0.2);
  act.kick(4.1, -1);
  act.frame(4.7, 3, 0.729, 0);
  assert.equal(drop[48], 1144);
});

void test('four successful kicks force the prize into the chute and four more pull it back up', (t) => {
  const { act, pick } = fixture(t, 27);
  const p = pick('claw').geometry.positions;
  act.wreck(0.91);
  act.frame(2.2, 3, 0.691, 0);
  const raised = centre(p, 49);
  assert.ok(Math.abs(raised - 425) < 2);
  for (let j = 0; j < 4; j++) act.kick(2.4 + j * 0.23, 1);
  act.frame(3.54, 3, 0.691, 0);
  assert.ok(Math.abs(centre(p, 97) - 649) < 2);
  for (let j = 0; j < 4; j++) act.kick(3.9 + j * 0.21, -1);
  act.frame(5.24, 3, 0.691, 0);
  assert.equal(centre(p, 49), raised);
});

void test('the wreck holds the live passengers in the coach, barn and postage flap during the next lull', (t) => {
  for (const level of [13, 25, 28]) {
    const { act, pick } = fixture(t, level);
    act.wreck(2);
    act.frame(6.29, 0, 0.79, 0);
    const rider = pick('passenger');
    assert.equal(rider.visible, true);
    const y = rider.y;
    act.kick(6.37, 1);
    act.frame(6.466, 3, 0.79, 0);
    assert.ok(rider.y < y - 4);
  }
});

void test('the wreck pins the fruit between the chapel teeth and leaves the toe tag hooked across the drawer', (t) => {
  const chapel = fixture(t, 14);
  chapel.act.wreck(1.4);
  chapel.act.frame(5.64, 3, 0.668, 0);
  const tooth = chapel.pick('treat').geometry.positions;
  assert.equal(tooth[48], 849);
  chapel.act.kick(5.79, 1);
  chapel.act.frame(5.881, 3, 0.668, 0);
  assert.ok((tooth[48] ?? 0) > 858);
  const cliff = fixture(t, 16);
  cliff.act.wreck(2.2);
  cliff.act.frame(5.62, 3, 0.699, 0);
  const tag = cliff.pick('tag', -2).geometry.positions;
  assert.ok((tag[20] ?? 0) > 920);
});

function area(p: Float32Array, i: number) {
  const x = p[i] ?? 0;
  const y = p[i + 1] ?? 0;
  return (
    ((p[i + 2] ?? 0) - x) * ((p[i + 5] ?? 0) - y) -
    ((p[i + 4] ?? 0) - x) * ((p[i + 3] ?? 0) - y)
  );
}

void test('each landed kick prises open another coffin and reveals a pair of eyes', (t) => {
  const { act, pick } = fixture(t, 15);
  const wheel = pick('wheel').geometry.positions;
  const eye = wheel.length - 9 * 48 + 24;
  act.wreck(0.51);
  act.frame(2.7, 3, 0.68, 0);
  assert.ok(area(wheel, eye) > 125);
  assert.equal(area(wheel, eye + 96), 0);
  act.kick(3.04, -1);
  act.frame(3.81, 3, 0.68, 0);
  assert.ok(area(wheel, eye + 96) > 125);
  assert.ok(area(wheel, eye + 104) > 125);
  assert.equal(area(wheel, eye + 144), 0);
});

void test('the prize blinks at the top of the claw lift then hides both eyes behind the egg pile', (t) => {
  const { act, pick } = fixture(t, 27);
  const claw = pick('claw').geometry.positions;
  act.frame(1.91, 3, 0.691, 0);
  const open = area(claw, 56);
  assert.ok(open > 288);
  act.frame(2.01, 3, 0.691, 0);
  assert.ok(Math.abs(area(claw, 56) - open * 0.12) < 0.01);
  act.frame(2.68, 3, 0.691, 0);
  assert.equal(area(claw, 56), 0);
  assert.equal(area(claw, 64), 0);
});

void test('the mask lifts with the toenail and the right foot kicks out of the drawer even in mirrored travel', (t) => {
  const { act, pick } = fixture(t, 16);
  const face = pick('distance').geometry.positions;
  const mask = pick('pleats').geometry.positions;
  act.frame(0, 3, 0.699, 0);
  assert.ok(Math.abs(centre(face, 0) - 793) < 0.01);
  assert.ok(Math.abs(centre(face, 9) - 372) < 0.01);
  const seam = mask[63] ?? 0;
  assert.ok(area(face, 16) > 10000);
  act.view.scale.x *= -1;
  act.frame(1.78, 3, 0.699, 0);
  assert.ok(centre(face, 1) < 369);
  assert.ok((mask[63] ?? 0) < seam - 8);
  assert.ok(area(face, 16) < -10000);
  assert.ok(Math.abs(centre(face, 16) - 651) < 0.01);
  act.frame(2.17, 3, 0.699, 0);
  assert.ok(centre(face, 16) < 629);
  assert.ok(centre(face, 17) < 504);
  assert.ok(area(face, 16) < -18500);
});

void test('passengers caught in the wreck keep their expression across the start of the next lap', (t) => {
  for (const [id, lap] of [
    [13, 6.72],
    [25, 6.71],
    [28, 6.46],
  ] as const) {
    const { act, pick } = fixture(t, id);
    act.wreck(1);
    const rider = pick('passenger');
    act.frame(lap - 0.00001, 0, 0.8, 0);
    const before = rider.geometry.positions.slice();
    act.frame(lap + 0.00001, 0, 0.8, 0);
    const after = rider.geometry.positions;
    let worst = 0;
    for (let j = 0; j < before.length; j++)
      worst = Math.max(worst, Math.abs((after[j] ?? 0) - (before[j] ?? 0)));
    assert.ok(worst < 0.1);
    assert.equal(rider.visible, true);
  }
});

void test('the wide camera keeps the masked eyes up and both prints covering the frame through a long slide', () => {
  for (const id of [16, 27]) {
    const scene = frameReturnVenue(id, 844, 296, 155);
    if (!scene) throw new Error('missing panorama');
    const { span, top, pan } = scene;
    const margin = 844 * 0.52 + span * 0.5;
    const upper = id === 16 ? 343 / 1368 : 390 / 1536;
    assert.ok(top + span * upper > 1.5);
    assert.ok(top + span / 1.5 > 305);
    for (const shift of [-8080, -175, 0, 113, 8080]) {
      const x = rollReturnVenue(shift, pan, span, margin);
      assert.ok(span - x > margin);
      assert.ok(1.5 * span + x > 844 * 0.52);
      const edge = id === 16 ? 1024 / 1368 : 1200 / 1536;
      assert.ok(x + span * (1.5 - edge) > 844 * 0.52);
    }
  }
  assert.equal(rollReturnVenue(-421, -26, 1440, 1385.6), -447);
});
