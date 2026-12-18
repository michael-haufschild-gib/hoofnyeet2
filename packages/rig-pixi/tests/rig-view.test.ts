import assert from 'node:assert/strict';
import test from 'node:test';
import { createScope } from '../../core/src/index.ts';
import {
  composeSkin,
  createPose,
  IDENTITY_AFFINE,
  playClip,
  type Pose,
  POSE_STRIDE,
  type Rig,
  sample,
  setupPose,
  solveSocket,
  solveWorld,
  type Track,
} from '../../rig/src/index.ts';
import { sceneProbe } from '../../testkit/src/index.ts';
import { type Container, MeshSimple, Sprite } from 'pixi.js';
import { RigView } from '../src/index.ts';
import { puppet, puppetArt } from './fixtures/puppet.ts';

/** Fury's facing flip, placed at (100, 50). */
const FLIPPED = { a: -1, b: 0, c: 0, d: 1, tx: 100, ty: 50 };

/** A puppet view in the default skin, owned by a fresh scope. */
function opened(): { r: Rig; view: RigView; pose: Pose } {
  const r = puppet();
  const view = new RigView(r, puppetArt(), createScope('level'));
  view.skin(composeSkin(r, ['default']));
  return { r, view, pose: createPose(r) };
}

/** The pose of `clip` at `time` seconds, solved with `root`. */
function posed(
  r: Rig,
  pose: Pose,
  clip: string,
  time: number,
  root = IDENTITY_AFFINE,
) {
  const tracks: Track[] = [];
  playClip(tracks, 0, clip).time = time;
  sample(r, tracks, 0, pose);
  solveWorld(r, pose, root);
}

/** The container labelled `label` directly under `parent`. */
function child(parent: Container, label: string): Container {
  const found = parent.children.find((c) => c.label === label);
  if (found === undefined) throw new Error(`no ${label} under ${parent.label}`);
  return found;
}

/** The six numbers of a container's local transform after an update. */
function transformOf(c: Container): number[] {
  c.updateLocalTransform();
  const m = c.localTransform;
  return [m.a, m.b, m.c, m.d, m.tx, m.ty];
}

/** The paths sceneProbe gives the view and its direct children, in draw order. */
function slotOrder(view: RigView): string[] {
  return sceneProbe(view.view)
    .map((line) => line.path)
    .filter((path) => path.split('/').length <= 2);
}

/** Each of `actual` within `tolerance` of `expected`. */
function near(
  actual: readonly number[],
  expected: readonly number[],
  tolerance: number,
) {
  assert.equal(actual.length, expected.length);
  actual.forEach((v, i) =>
    assert.ok(
      Math.abs(v - (expected[i] ?? Number.NaN)) <= tolerance,
      `[${i}] ${v} vs ${expected[i]}`,
    ),
  );
}

void test('a RigView of the puppet holds one hidden container per slot, labelled by slot in setup order, until it gets a skin', () => {
  const r = puppet();
  const view = new RigView(r, puppetArt(), createScope('level'));
  const lines = sceneProbe(view.view);
  assert.deepEqual(
    lines.map((line) => [line.path, line.visible]),
    [
      ['puppet', true],
      ['puppet/leg', false],
      ['puppet/torso', false],
      ['puppet/arm', false],
      ['puppet/head', false],
      ['puppet/glow', false],
      ['puppet/grip', false],
      ['puppet/hitbox', false],
    ],
  );
  view.apply(createPose(r));
  assert.equal(sceneProbe(view.view).filter((line) => line.visible).length, 1);
});

void test('skin builds a sprite per region at its pivot, offset, turn and size, a mesh per sliced limb along its bone, and nothing for a point or a hull', () => {
  const { view } = opened();
  const torso = child(view.view, 'torso');
  const body = child(torso, 'body');
  assert.ok(body instanceof Sprite);
  assert.deepEqual(
    [
      body.anchor.x,
      body.anchor.y,
      body.x,
      body.y,
      body.rotation,
      body.width,
      body.height,
      body.texture.label,
    ],
    [0.5, 0.5, 20, 0, 1.5, 44, 24, 'body'],
  );
  const limb = child(child(view.view, 'leg'), 'limb');
  assert.ok(limb instanceof MeshSimple);
  assert.deepEqual(Array.from(limb.vertices), [0, -7, 30, -7, 30, 7, 0, 7]);
  const run = Math.hypot(-2, 56);
  const [nx, ny] = [(-56 / run) * 7, (-2 / run) * 7];
  near(
    Array.from(limb.geometry.getBuffer('aUV').data),
    [
      (8 - nx) / 16,
      (4 - ny) / 64,
      (6 - nx) / 16,
      (60 - ny) / 64,
      (6 + nx) / 16,
      (60 + ny) / 64,
      (8 + nx) / 16,
      (4 + ny) / 64,
    ],
    1e-6,
  );
  assert.deepEqual(
    [
      child(view.view, 'grip').children.length,
      child(view.view, 'hitbox').children.length,
    ],
    [0, 0],
  );
  assert.deepEqual(
    child(view.view, 'head').children.map((c) => [c.label, c.visible]),
    [
      ['plain', false],
      ['grin', false],
    ],
  );
});

void test('apply places every shown slot at its bone world matrix, a mirrored root included, to 1e-9 px and radians', () => {
  const { r, view, pose } = opened();
  for (const [time, root] of [
    [0.3, IDENTITY_AFFINE],
    [0.7, FLIPPED],
  ] as const) {
    posed(r, pose, 'wave', time, root);
    view.apply(pose);
    for (const [s, name] of r.slots.entries()) {
      const slot = child(view.view, name);
      if (!slot.visible) continue;
      const o = (r.slotBone[s] ?? 0) * POSE_STRIDE;
      near(
        transformOf(slot),
        Array.from(pose.world.subarray(o, o + POSE_STRIDE)),
        1e-9,
      );
    }
  }
  assert.deepEqual(
    r.slots.map((name) => child(view.view, name).visible),
    [true, true, true, true, false, false, false],
  );
});

void test('apply shows the attachment the pose names, hides a slot at -1, and tints a slot by its rgba: the top three bytes as tint, the low byte as alpha', () => {
  const { r, view, pose } = opened();
  posed(r, pose, 'grin', 0.75);
  pose.rgba[2] = 0x80402040;
  view.apply(pose);
  const head = child(view.view, 'head');
  assert.deepEqual(
    head.children.map((c) => [c.label, c.visible]),
    [
      ['plain', false],
      ['grin', true],
    ],
  );
  assert.equal(child(view.view, 'glow').visible, true);
  const arm = child(view.view, 'arm');
  assert.deepEqual(
    [arm.tint, arm.alpha, child(view.view, 'glow').blendMode],
    [0x804020, 0x40 / 0xff, 'add'],
  );
  pose.attachment[4] = -1;
  pose.attachment[3] = r.attachmentIndex.get('plain') ?? -9;
  view.apply(pose);
  assert.deepEqual(
    [child(view.view, 'glow').visible, head.children.map((c) => c.visible)],
    [false, [true, false]],
  );
});

void test('sceneProbe order changes only on orderChanged: a reordered pose without the flag keeps the order, the flag re-sorts the slots and is cleared', () => {
  const { view, pose } = opened();
  view.socket('hat');
  view.apply(pose);
  const setup = slotOrder(view);
  assert.deepEqual(setup, [
    'puppet',
    'puppet/leg',
    'puppet/torso',
    'puppet/arm',
    'puppet/head',
    'puppet/glow',
    'puppet/grip',
    'puppet/hitbox',
    'puppet/hat',
  ]);
  pose.order.set([6, 5, 4, 3, 2, 1, 0]);
  pose.orderChanged = false;
  view.apply(pose);
  assert.deepEqual(slotOrder(view), setup);
  pose.orderChanged = true;
  view.apply(pose);
  assert.deepEqual(
    [slotOrder(view), pose.orderChanged],
    [
      [
        'puppet',
        'puppet/hitbox',
        'puppet/grip',
        'puppet/glow',
        'puppet/head',
        'puppet/arm',
        'puppet/torso',
        'puppet/leg',
        'puppet/hat',
      ],
      false,
    ],
  );
});

void test('a drawOrder clip re-sorts the view once when sampling changes the order and again when setupPose restores it, never in between', () => {
  const { r, view, pose } = opened();
  view.apply(pose);
  const sorts: string[][] = [];
  const order = () =>
    slotOrder(view)
      .slice(1)
      .map((path) => path.slice('puppet/'.length));
  for (const time of [0.2, 0.6, 0.8]) {
    posed(r, pose, 'duck', time);
    const flagged = pose.orderChanged;
    view.apply(pose);
    sorts.push([String(flagged), ...order()]);
  }
  setupPose(r, pose);
  solveWorld(r, pose, IDENTITY_AFFINE);
  const restored = pose.orderChanged;
  view.apply(pose);
  assert.deepEqual(sorts, [
    ['false', 'leg', 'torso', 'arm', 'head', 'glow', 'grip', 'hitbox'],
    ['true', 'leg', 'head', 'glow', 'torso', 'arm', 'grip', 'hitbox'],
    ['false', 'leg', 'head', 'glow', 'torso', 'arm', 'grip', 'hitbox'],
  ]);
  assert.deepEqual(
    [restored, order()],
    [true, ['leg', 'torso', 'arm', 'head', 'glow', 'grip', 'hitbox']],
  );
});

void test('socket hands out one container per socket, above every slot, that apply places at the matrix solveSocket gives', () => {
  const { r, view, pose } = opened();
  const hat = view.socket('hat');
  assert.equal(view.socket('hat'), hat);
  const hand = view.socket('hand');
  posed(r, pose, 'wave', 0.4, FLIPPED);
  view.apply(pose);
  for (const [name, socket] of [
    ['hat', hat],
    ['hand', hand],
  ] as const) {
    const expected = new Float64Array(6);
    solveSocket(r, pose, name, expected);
    near(transformOf(socket), Array.from(expected), 1e-9);
  }
  assert.deepEqual(
    view.view.children.slice(-2).map((c) => c.label),
    ['hat', 'hand'],
  );
});

void test('skin swaps what the slots show: default under bruised draws the bruised torso and frees every sprite and mesh of the skin before', () => {
  const { r, view, pose } = opened();
  view.apply(pose);
  const before = child(child(view.view, 'torso'), 'body');
  const limb = child(child(view.view, 'leg'), 'limb');
  assert.ok(limb instanceof MeshSimple);
  const buffers = [...limb.geometry.buffers];
  view.skin(composeSkin(r, ['default', 'bruised']));
  view.apply(pose);
  const after = child(child(view.view, 'torso'), 'body');
  assert.ok(after instanceof Sprite);
  assert.deepEqual(
    [
      before.destroyed,
      limb.destroyed,
      buffers.map((b) => b.destroyed),
      after.texture.label,
      after.visible,
    ],
    [true, true, [true, true, true], 'body-bruised', true],
  );
});

void test('a RigView refuses a pose, a skin or a socket of another rig with a RangeError that says what to pass instead', () => {
  const { r, view } = opened();
  const other = { ...r, id: 'other' as const };
  const short: Pose = { ...createPose(r), attachment: new Int16Array(2) };
  assert.throws(
    () => view.apply(short),
    /was applied a pose of 2 slots and 5 bones: apply poses made by createPose of the rig/,
  );
  assert.throws(
    () => view.skin(composeSkin(other, ['default'])),
    /was given a skin of rig 'other': compose the skin with composeSkin/,
  );
  assert.throws(
    () => view.socket('crown'),
    /Rig 'puppet' has no socket 'crown': its sockets are hat, hand\./,
  );
});

void test('the scope that owns a RigView lists it in live() and destroys its slots, sprites and meshes at its end, never the art; an earlier destroy() makes that a no-op', () => {
  const r = puppet();
  const art = puppetArt();
  const scope = createScope('level');
  const view = new RigView(r, art, scope);
  view.skin(composeSkin(r, ['default']));
  const sprite = child(child(view.view, 'torso'), 'body');
  assert.deepEqual(scope.live(), ['level:rig:puppet']);
  scope.dispose();
  assert.deepEqual(
    [
      view.view.destroyed,
      sprite.destroyed,
      art('body').destroyed,
      scope.live(),
    ],
    [true, true, false, []],
  );
  const early = new RigView(r, art, createScope('run'));
  early.destroy();
  early.destroy();
  assert.equal(early.view.destroyed, true);
  assert.throws(
    () => early.apply(createPose(r)),
    /was applied a pose after destroy\(\) or the end of its scope/,
  );
});
