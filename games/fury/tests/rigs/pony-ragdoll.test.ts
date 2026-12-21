import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createScope } from '../../../../packages/core/src/index';
import { loadPhysics } from '../../../../packages/physics/src/index';
import {
  composeSkin,
  createPose,
  type Pose,
} from '../../../../packages/rig/src/index';
import { Atlas, gridFrames } from '../../../../packages/render/src/index';
import { RigView } from '../../../../packages/rig-pixi/src/index';
import { PONY_FRAMES } from '../../src/rigs/pony';
import { createFury } from '../../src/sim/sim';
import { FuryArt } from '../../src/view/art';
import { ponyBody } from '../../src/view/deaths';
import { PonyMoves } from '../../src/view/pony/moves';
import {
  type Bleed,
  DEAD_PONY,
  dressDead,
  GoreWorld,
} from '../../src/view/pony/ragdoll';
import type { Throw } from '../../src/view/pony/tumble';
import { stepOnce } from '../support/fury-bot';
import { compiledPony } from './compiled-pony';

const rig = compiledPony();
const STANDING = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
const BOX: Throw = { x: 0, y: -60, w: 40, h: 50, vx: 300, vy: -400, spin: 4 };

/** Where bone `bone` starts in `p`'s world, px, rounded. */
function at(p: Pose, bone: string): [number, number] {
  const o = (rig.boneIndex.get(bone) ?? 0) * 6;
  return [Math.round(p.world[o + 4] ?? 0), Math.round(p.world[o + 5] ?? 0)];
}

/**
 * Every frame the pony draws, as a texture labelled by its frame: an atlas
 * over a sheet still on its way, as FuryArt hands one out.
 */
const PICTURES = new Atlas(
  new FuryArt().get('/art/pony-sheet.webp'),
  gridFrames([...PONY_FRAMES], 64, 16),
);

/** A pony as PonyView draws it, its rig's view in the pictures of PICTURES, posed two sim steps on. */
function livePony() {
  const s = createFury({ seed: 11 });
  const moves = new PonyMoves(rig);
  const pose = createPose(rig);
  for (const _ of [0, 1]) {
    moves.update(s, null);
    moves.sample(pose);
    stepOnce(s);
  }
  const skin = composeSkin(rig, ['bubblegum']);
  const worn = new RigView(
    rig,
    (frame) => PICTURES.frame(frame),
    createScope('pony'),
  );
  worn.skin(skin);
  return { pose, skin, worn };
}

/** The label of the texture each child of each of `view`'s slots shows, '' for a child with none. */
function labels(view: RigView['view']) {
  return view.children.map((slot) =>
    slot.children.map((shown) =>
      String(Reflect.get(Object(Reflect.get(shown, 'texture')), 'label') ?? ''),
    ),
  );
}

/** A gore world of `cap` bodies with a dead pony knocked by `knock`, and every stump bleed it reports. */
async function deadPony(knock: readonly [number, number], cap = 64) {
  const bled: number[][] = [];
  const bleed: Bleed = (x, y, side) => bled.push([x, y, side]);
  const world = new GoreWorld(await loadPhysics(), 2300, cap, bleed);
  const pony = livePony();
  const dressed = dressDead(pony.worn.view, rig, pony.pose, pony.skin);
  const fits = world.room(7);
  const doll = world.ragdoll(
    { rig, pose: pony.pose, root: STANDING, body: ponyBody(), ...dressed },
    knock,
  );
  return { world, doll, look: dressed.look, bled, fits, pony, dressed };
}

void test('dressDead draws the dead pony as a view labelled dead-pony, each slot with the very texture the pony wore there, and its face the skull', () => {
  const pony = livePony();
  const dressed = dressDead(pony.worn.view, rig, pony.pose, pony.skin);
  const head = rig.slotIndex.get('head') ?? -1;
  assert.deepEqual(
    [
      dressed.view.view.label,
      labels(dressed.view.view),
      rig.attachments[dressed.look.attachment[head] ?? -1],
    ],
    [DEAD_PONY, labels(pony.worn.view), 'face:skull'],
  );
  assert.equal(labels(pony.worn.view)[3]?.[0], 'coats/bubblegum/sprites/torso');
});

void test('a dead pony knocked 380 px/s right and 520 up flies that way: 0.1 s on (12 sim ticks, 6 steps) its torso is 32 px right and 35 px up', async () => {
  const { world, look, fits } = await deadPony([380, -520]);
  const from = at(look, 'body');
  world.advance(12);
  const to = at(look, 'body');
  assert.deepEqual([fits, to[0] - from[0], to[1] - from[1]], [true, 32, -35]);
  world.free();
});

void test('a dead pony goes limp and comes to rest on the ground: from 2.5 s to 3 s after it falls its torso moves under a pixel, its hooves no lower than the ground at 6 px', async () => {
  const { world, look } = await deadPony([0, -200]);
  world.advance(300);
  const resting = at(look, 'body');
  world.advance(60);
  const still = at(look, 'body');
  const lowest = Math.max(
    ...['backLeg1', 'backLeg2', 'frontLeg1', 'frontLeg2'].map(
      (leg) => at(look, leg)[1],
    ),
  );
  assert.deepEqual(
    [still[0] - resting[0], still[1] - resting[1], lowest <= 6],
    [0, 0, true],
  );
  world.free();
});

void test('cutting the head off a dead pony flings it 100 px or more from the torso in 0.5 s and bleeds from the stump and the head on every other step for 45 steps, 46 bleeds in all, then stops', async () => {
  const { world, doll, look, bled } = await deadPony([0, -200]);
  world.advance(2);
  doll.cut('head', 500, 1200);
  doll.cut('head', 500, 1200);
  world.advance(60);
  const [hx, hy] = at(look, 'head');
  const [bx, by] = at(look, 'body');
  const apart = Math.hypot(hx - bx, hy - by) >= 100;
  world.advance(120);
  assert.deepEqual([apart, bled.length], [true, 46]);
  world.free();
});

void test('a gore world steps every second sim tick: a box flung with a 1-step hold is still held after one tick and tumbling after two, drawn halfway between steps on the odd tick', async () => {
  const world = new GoreWorld(await loadPhysics(), 2300, 8, () => {});
  const box = world.fling(BOX, 1);
  world.advance(1);
  const first = [box.state, world.alpha];
  world.advance(1);
  assert.deepEqual(
    [first, [box.state, world.alpha]],
    [
      ['held', 0.5],
      ['tumbling', 0],
    ],
  );
  world.free();
});

async function measuredWorld(t: TestContext) {
  const loader = await loadPhysics();
  const made = t.mock.method(loader, 'world');
  const world = new GoreWorld(loader, 2300, 8, () => {});
  const raw = made.mock.calls[0]?.result;
  made.mock.restore();
  t.after(() => world.free());
  if (!raw) assert.fail('Missing Rapier world');
  return { world, raw };
}

void test('an empty gore world steps once for the floor and once to retire a body, keeping odd ticks for the next hold', async (t) => {
  const { world, raw } = await measuredWorld(t);
  const step = t.mock.method(raw, 'step');
  const read = t.mock.method(raw, 'read');
  const work = () => [step.mock.callCount(), read.mock.callCount()];
  world.advance(1201);
  assert.deepEqual(work(), [1, 1]);
  assert.equal(world.alpha, 0.5);
  const box = world.fling(BOX, 2);
  world.advance(1);
  assert.deepEqual([box.state, world.alpha], ['held', 0]);
  world.advance(2);
  assert.equal(box.state, 'tumbling');
  assert.deepEqual(work(), [3, 4]);
  world.drop(box);
  world.advance(1);
  assert.deepEqual(work(), [3, 4]);
  world.advance(1);
  assert.deepEqual(work(), [4, 5]);
  world.advance(1200);
  assert.deepEqual(work(), [4, 5]);
  assert.equal(world.alpha, 0);
});

function impact(
  { world, raw }: Awaited<ReturnType<typeof measuredWorld>>,
  tick: number,
  hits: number[][],
) {
  world.advance(1);
  if (world.alpha === 0)
    raw.contacts((a, b, speed) => hits.push([tick, a, b, speed]));
}

void test('skipping a vacant floor preserves real Rapier impacts and pose history across long odd gaps and immediate rethrows', async (t) => {
  const quiet = await measuredWorld(t);
  const control = await measuredWorld(t);
  const steps = t.mock.method(control.raw, 'step');
  for (const gap of [1201, 1199, 0]) {
    // This cue stays held, outside Rapier, forcing the original full cadence.
    const pending = control.world.fling(BOX, 3000);
    const before = steps.mock.callCount();
    const due = Math.floor(control.world.alpha + gap / 2);
    control.world.advance(gap);
    quiet.world.advance(gap);
    assert.equal(steps.mock.callCount() - before, due);
    assert.equal(pending.body, null);
    control.world.drop(pending);
    const a = control.world.fling(BOX, 2);
    const b = quiet.world.fling(BOX, 2);
    const reference: number[][] = [];
    const impacts: number[][] = [];
    for (let tick = 1; tick <= 480; tick++) {
      impact(control, tick, reference);
      impact(quiet, tick, impacts);
      assert.equal(quiet.world.alpha, control.world.alpha);
      assert.deepEqual(b, a);
    }
    assert.ok((reference[0]?.[3] ?? 0) > 100);
    assert.deepEqual(impacts, reference);
    assert.ok(a.still >= 4);
    control.world.drop(a);
    quiet.world.drop(b);
  }
});

void test('a flying body gets the same rest signal with grouped frames and never settles at the crest', async () => {
  const loader = await loadPhysics();
  for (const side of [-1, 1]) {
    const toss = { ...BOX, vx: side * 525, vy: -740, spin: side * 15 };
    const a = new GoreWorld(loader, 2300, 8, () => {});
    const b = new GoreWorld(loader, 2300, 8, () => {});
    const x = a.fling(toss, 1);
    const y = b.fling(toss, 1);
    for (let i = 0; i < 40; i++) {
      a.advance(12);
      for (let j = 0; j < 12; j++) b.advance(1);
      assert.equal(x.still, y.still);
      if (i < 6) assert.equal(x.still, 0);
    }
    assert.ok(x.still >= 4);
    assert.ok((x.at[4] ?? -100) > -32);
    a.drop(x);
    b.drop(y);
    assert.deepEqual([x.body, y.body], [null, null]);
    a.free();
    b.free();
  }
});

void test('a gore world capped at 16 bodies, the ground and 15 tumbling boxes, freezes the 7 oldest boxes to make room for a dead pony', async () => {
  const world = new GoreWorld(await loadPhysics(), 2300, 16, () => {});
  const boxes = Array.from({ length: 15 }, (_, i) =>
    world.fling({ ...BOX, x: i * 50 }, 1),
  );
  world.advance(2);
  const tumbling = boxes.filter((box) => box.state === 'tumbling').length;
  const fits = world.room(7);
  assert.deepEqual(
    [tumbling, fits, boxes.map((box) => box.state === 'frozen')],
    [15, true, boxes.map((_, i) => i < 7)],
  );
  world.free();
});
void test('a slow rebound still falling freely in moon gravity clears the apex and only settles on the ground', async () => {
  const world = new GoreWorld(await loadPhysics(), 2300 * 0.32, 8, () => {});
  const box = world.fling(
    {
      x: 252.57,
      y: -257.69,
      w: 62.4,
      h: 83.2,
      vx: -18.27,
      vy: -132.4,
      spin: -0.648,
    },
    0,
  );
  let crest = 0;
  for (let tick = 0; tick < 36; tick++) {
    world.advance(2);
    crest = Math.max(crest, box.still);
  }
  assert.ok((box.at[4] ?? 0) < -190);
  assert.ok(crest < 4, 'free fall cannot count four steps of rest');
  world.advance(480);
  assert.ok((box.at[4] ?? -100) > -53);
  assert.ok(box.still >= 4);
  world.free();
});
