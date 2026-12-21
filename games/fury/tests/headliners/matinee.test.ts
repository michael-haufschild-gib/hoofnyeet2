import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import {
  compileRig,
  createPose,
  IDENTITY_AFFINE,
  playClip,
  POSE_STRIDE,
  sample,
  solveSocket,
  solveWorld,
  type Track,
} from '../../../../packages/rig/src/index';
import {
  headlinerRig,
  type HeadlinerPlan,
} from '../../src/rigs/headliners/joints';
import { MATINEE } from '../../src/rigs/matinee/acts';
import { WAVES } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { HeadlinerPerformance } from '../../src/view/headliners/performance';
import { stepOnce } from '../support/fury-bot';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

const frames = new Set(['0', '1', '2', '3', '4', '5']);

function poseAt(
  plan: HeadlinerPlan,
  move: 'charge' | 'pitch' | 'struck',
  time: number,
) {
  const compiled = compileRig(headlinerRig(plan), frames);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.error));
  const rig = compiled.value;
  const pose = createPose(rig);
  const tracks: Track[] = [];
  const track = playClip(tracks, 0, move);
  track.time = time;
  track.additive = true;
  sample(rig, tracks, 0, pose);
  solveWorld(rig, pose, IDENTITY_AFFINE);
  function pin(name: string) {
    const matrix = new Float64Array(POSE_STRIDE);
    solveSocket(rig, pose, name, matrix);
    return { x: matrix[4] ?? 0, y: matrix[5] ?? 0 };
  }
  function bone(name: string) {
    const i = rig.boneIndex.get(name);
    if (i === undefined) throw new Error('No bone ' + name);
    const off = i * POSE_STRIDE;
    const [a = 0, b = 0, c = 0, d = 0, x = 0, y = 0] = pose.world.subarray(
      off,
      off + POSE_STRIDE,
    );
    return { x, y, flip: Math.sign(a * d - b * c) };
  }
  const order = Array.from(pose.order, (i) => rig.slots[i]);
  function picture(slot: string) {
    const i = rig.slots.indexOf(slot);
    return rig.attachments[pose.attachment[i] ?? -1] ?? null;
  }
  return { pin, bone, order, picture };
}

void test('all twelve mourners lead their late charge with a visible limb pointing toward the pony', () => {
  assert.equal(Object.keys(MATINEE).length, 12);
  for (const plan of Object.values(MATINEE)) {
    const pose = poseAt(plan, 'charge', 0.86);
    const { x, y } = pose.pin('flank');
    assert.ok(plan.front * x > 45, plan.id + ' x ' + x);
    assert.ok(y < -20 && y > -150, plan.id + ' y ' + y);
    assert.equal(typeof pose.picture(plan.flank[0]), 'string', plan.id);
  }
});

void test('the five paired performers hold their first and second props in separate grips', () => {
  const { popcorn, toasterBoss, widow, dove, blueSun } = MATINEE;
  for (const plan of [popcorn, toasterBoss, widow, dove, blueSun]) {
    const { pin } = poseAt(plan, 'pitch', 0.2);
    const a = pin('feed');
    const b = pin('feed2');
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 30, plan.id);
  }
});

void test('the piano keeps the second tomato on its keys during a 368 ms double throw', () => {
  const state = createFury({ seed: 11, route: ['carnival', 'farm'] });
  state.phase = 'wave';
  state.wave = WAVES - 1;
  state.pony.invuln = 30;
  for (let n = 0; n < 1200; n += 1) {
    stepOnce(state);
    const e = state.enemies.find(
      (a) => a.actor === 'piano' && a.kind === 'boss' && a.ammo === 2,
    );
    if (!e) continue;
    const first = e.next;
    const next = first + 0.368;
    const performer = new HeadlinerPerformance('piano');
    performer.fire(first);
    const s = { ...state, grid: { ...state.grid, beat: 0.368 } };
    const encore = { ...e, ammo: 1, next };
    performer.update(s, encore, next - 0.082);
    assert.equal(performer.loaded, 1);
    const grip = new Float64Array(POSE_STRIDE);
    solveSocket(performer.rig, performer.pose, 'feed', grip);
    assert.ok(Math.abs(performer.muzzle.x - (grip[4] ?? 0)) < 0.0001);
    assert.ok(Math.abs(performer.muzzle.y - (grip[5] ?? 0)) < 0.0001);
    performer.update(s, encore, next - 0.01);
    assert.equal(Math.abs(performer.muzzle.x), 54);
    return;
  }
  throw new Error('Missing double throw');
});

void test('Doctor Frostbite turns heel first while the monocle and blade keep facing the lane', () => {
  const { frostbite } = MATINEE;
  const warning = poseAt(frostbite, 'charge', 0.32);
  const lunge = poseAt(frostbite, 'charge', 0.86);
  assert.equal(warning.bone('foot').flip, 1);
  assert.equal(lunge.bone('foot').flip, -1);
  assert.equal(lunge.bone('monocle').flip, 1);
  assert.equal(lunge.bone('blade').flip, 1);
});

void test('a blow clamps the grill lid over the widow and the mitt stays in front', () => {
  const { widow } = MATINEE;
  const before = poseAt(widow, 'struck', 0).order;
  const hit = poseAt(widow, 'struck', 0.36).order;
  assert.ok(before.indexOf('lid') < before.indexOf('face'));
  assert.ok(hit.indexOf('veil') < hit.indexOf('lid'));
  assert.equal(hit.at(-1), 'mitt');
  assert.deepEqual(poseAt(widow, 'struck', 1).order, before);
});

void test('a blow flushes the commodore and washes the dove’s face below her hat', () => {
  const { shitbeard, dove } = MATINEE;
  const sunk = poseAt(shitbeard, 'struck', 0.33);
  const wet = poseAt(dove, 'struck', 0.34);
  assert.ok(sunk.bone('admiral').y > -100);
  assert.ok(wet.bone('face').y > -100);
  assert.ok(wet.bone('face').y - wet.bone('plumes').y > 65);
});

void test('a returned seal reveals the tiny bishop only while the worm is unwound', () => {
  const { rites } = MATINEE;
  assert.equal(poseAt(rites, 'struck', 0).picture('bishop'), null);
  assert.equal(poseAt(rites, 'struck', 0.38).picture('bishop'), '4');
  assert.equal(poseAt(rites, 'struck', 1).picture('bishop'), null);
});
