import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import sharp from 'sharp';
import { Atlas, gridFrames } from '../../../../packages/render/src/index';
import {
  POSE_STRIDE,
  skinAttachment,
} from '../../../../packages/rig/src/index';
import { type BossActor } from '../../src/sim/content/bosses';
import {
  bossAmmo,
  REALMS,
  type RealmId,
  WAVES,
} from '../../src/sim/content/realms';
import { actorDef } from '../../src/sim/content/roster';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { FuryArt } from '../../src/view/art';
import { Headliner } from '../../src/view/headliners/headliner';
import { HeadlinerPerformance } from '../../src/view/headliners/performance';
import { loadBarrel } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

const cast: BossActor[] = [
  'baler',
  'jaws',
  'piano',
  'officeGoose',
  'mothership',
  'reaper',
  'lobster',
  'turkey',
  'boar',
  'diva',
  'appendix',
  'cuckoo',
  'sun',
];

function opening(actor: BossActor) {
  const home = REALMS.find((r) => r.boss === actor);
  const route: RealmId[] = home ? [home.id, 'farm'] : ['farm'];
  const s = createFury({ seed: 11, route });
  s.phase = 'wave';
  s.wave = WAVES - 1;
  s.pony.invuln = 40;
  for (let i = 0; i < 60; i += 1) {
    stepOnce(s);
    const e = s.enemies.find((a) => a.kind === 'boss' && a.actor === actor);
    if (e) return { s, e };
  }
  throw new Error('No entrance for ' + actor);
}

function justBeforeShot(actor: BossActor) {
  const { s, e } = opening(actor);
  loadBarrel(e);
  for (let n = 0; n < 240 && (s.step + 1) * STEP < e.next; n += 1) stepOnce(s);
  return { s, e };
}

function close(got: number, want: number, where: string) {
  assert.ok(Math.abs(got - want) < 0.0001, where + ' ' + got + ' vs ' + want);
}

void test('every loaded headliner releases the painted round at the live projectile centre', () => {
  for (const actor of cast) {
    const { s, e } = justBeforeShot(actor);
    const act = new HeadlinerPerformance(actor);
    act.update(s, e, s.time);
    assert.equal(act.loaded, 1, actor);
    const { x, y } = act.muzzle;
    const ownerX = e.x;
    const ownerY = e.y;
    stepOnce(s);
    const shot = s.enemies.find((a) => a.kind === 'shot' && a.owner === e.uid);
    if (!shot) throw new Error('No opening shot for ' + actor);
    assert.equal(shot.actor, bossAmmo(actor));
    const height = actorDef(shot.actor).h * shot.size;
    close(act.shotHeight, height, actor + ' shot height');
    close(ownerX + x, shot.x, actor + ' x');
    close(ownerY - y, shot.y + height * 0.47, actor + ' y');
    act.fire(s.time);
    act.update(s, e, s.time);
    assert.equal(act.loaded, 0, actor);
    assert.deepEqual(act.muzzle, { x, y }, actor);
  }
});

void test('wear on a last-hit boss changes the pose and leaves the release point fixed', () => {
  for (const actor of cast) {
    const { s, e } = justBeforeShot(actor);
    const act = new HeadlinerPerformance(actor);
    act.update(s, e, s.time);
    const setup = act.pose.local.slice();
    const muzzle = { ...act.muzzle };
    act.update(s, { ...e, hp: 1 }, s.time);
    assert.notDeepEqual(act.pose.local, setup, actor);
    assert.deepEqual(act.muzzle, muzzle, actor);
    assert.equal(act.loaded, 1);
  }
});

function firstCharge(actor: BossActor) {
  const { s, e } = opening(actor);
  for (let tick = 0; tick < 240 && e.path.type !== 'lunge'; tick += 1)
    stepOnce(s);
  if (e.path.type !== 'lunge') throw new Error('No charge for ' + actor);
  return { s, e, before: e.at - e.path.span };
}

void test('the lunge poses point inward from either perch and hit the same spot when a display skips the warning', () => {
  for (const actor of cast) {
    const { s, e, before } = firstCharge(actor);
    const left = new HeadlinerPerformance(actor);
    const right = new HeadlinerPerformance(actor);
    const start = e.at - 0.09;
    const host = { ...e, side: -1 as const };
    for (let time = s.time; time < start; time += STEP)
      left.update(s, host, time);
    left.update(s, host, start);
    right.update(s, { ...e, side: 1 }, start);
    close(left.contact.x, -right.contact.x, actor + ' x');
    close(left.contact.y, right.contact.y, actor + ' y');
    assert.ok(left.contact.x > 20, actor + ' x ' + left.contact.x);
    assert.ok(left.contact.y < 0, actor + ' y ' + left.contact.y);
    assert.deepEqual(left.pose.local, right.pose.local);
    const wind = new HeadlinerPerformance(actor);
    wind.update(s, host, before);
    assert.notDeepEqual(wind.pose.local, left.pose.local, actor);
  }
});

/** Invert the posed limb’s matrix to sample the actual cell under the hoof. */
function coverage(
  act: HeadlinerPerformance,
  alpha: Uint8Array,
  dx: number,
  dy: number,
) {
  const { rig, skin, pose, contact } = act;
  const pin = rig.sockets.get('flank');
  if (!pin) throw new Error('No striking surface on ' + rig.id);
  const slot = rig.slotBone.indexOf(pin.bone);
  const cel = skinAttachment(rig, skin, slot, pose.attachment[slot] ?? -1);
  if (cel?.type !== 'region')
    throw new Error('Invisible striking surface on ' + rig.id);
  const offset = pin.bone * POSE_STRIDE;
  const [a = 0, b = 0, c = 0, d = 0, x = 0, y = 0] = pose.world.subarray(
    offset,
    offset + POSE_STRIDE,
  );
  const distanceX = contact.x + dx - x;
  const distanceY = contact.y + dy - y;
  const det = a * d - b * c;
  const u = (distanceX * d - distanceY * c) / det;
  const v = (distanceY * a - distanceX * b) / det;
  const frame = Number(cel.frame);
  const col = Math.floor(288 * (cel.pivot[0] + u / cel.w));
  const row = Math.floor(288 * (cel.pivot[1] + v / cel.h));
  if (col < 0 || row < 0 || col >= 288 || row >= 288) return 0;
  return (
    alpha[
      (Math.floor(frame / 3) * 288 + row) * 864 + (frame % 3) * 288 + col
    ] ?? 0
  );
}

void test('every original boss keeps the hoof and its two-pixel rim on solid paint throughout a charge', async () => {
  for (const actor of cast) {
    const file = actor === 'officeGoose' ? 'office-goose' : actor;
    const { data, info } = await sharp('public/arcade/acts/' + file + '.webp')
      .extractChannel(3)
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [864, 576], actor);
    const { s, e, before } = firstCharge(actor);
    const pose = new HeadlinerPerformance(actor);
    for (let t = before; t <= e.at + STEP; t += STEP) {
      pose.update(s, e, t);
      for (const [x, y] of [
        [0, 0],
        [-2, 0],
        [0, -2],
        [2, 0],
        [0, 2],
      ] as const) {
        const ink = coverage(pose, data, x, y);
        assert.ok(
          ink >= 225,
          actor + ' alpha ' + ink + ' at ' + x + ',' + y + ' t=' + t,
        );
      }
    }
  }
});

void test('the piano resets its hammer between paired tomatoes before taking up its second throw', () => {
  const { s, e } = opening('piano');
  const act = new HeadlinerPerformance('piano');
  for (let tick = 0; tick < 1200 && e.ammo !== 2; tick += 1) stepOnce(s);
  assert.equal(e.ammo, 2);
  for (let i = 0; i < 120 && e.ammo === 2; i += 1) stepOnce(s);
  assert.equal(e.ammo, 1);
  act.fire(s.time);
  act.update(s, e, s.time + 0.06);
  assert.equal(act.loaded, 0);
  act.update(s, e, e.next - STEP);
  assert.equal(act.loaded, 1);
  assert.equal(Math.abs(act.muzzle.x), 54);
  stepOnce(s);
  for (let i = 0; i < 120 && e.ammo === 1; i += 1) stepOnce(s);
  assert.equal(e.ammo, 0);
  act.fire(s.time);
  act.update(s, e, s.time + 0.01);
  assert.equal(act.loaded, 0);
});

function show(actor: BossActor) {
  const grid = gridFrames(['0', '1', '2', '3', '4', '5'], 288, 3);
  const art = new FuryArt();
  const sheet = new Atlas(art.actor(actor), grid);
  const pieces = sheet.keys.map((k) => sheet.frame(k));
  const act = new Headliner(actor, pieces, art.actor(bossAmmo(actor)), art);
  return { act, sheet };
}

void test('closing the whole stage during a candy bite destroys the lining once and keeps the atlas', () => {
  const { s, e } = justBeforeShot('jaws');
  const { act, sheet } = show('jaws');
  act.update(s, e, s.time);
  const parts = [...act.view.children];
  const lining = parts.find((part) => 'context' in part);
  if (!lining || !('context' in lining)) throw new Error('Missing gullet');
  const context = lining.context;
  if (!context || typeof context !== 'object' || !('destroyed' in context))
    throw new Error('No graphics context');
  act.view.destroy({ children: true, context: true });
  assert.equal(context.destroyed, true);
  assert.equal(parts.filter((part) => !part.destroyed).length, 0);
  assert.equal(sheet.frame('0').destroyed, false);
  sheet.destroy();
});

void test('removing the stage during a bite frees the gullet and leaves the shared candy artwork intact', () => {
  const { s, e } = justBeforeShot('jaws');
  const { act, sheet } = show('jaws');
  act.update(s, e, s.time);
  const gullet = act.view.children.find((child) => 'context' in child);
  if (!gullet || !('context' in gullet)) throw new Error('No mouth lining');
  const context = gullet.context;
  if (!context || typeof context !== 'object' || !('destroyed' in context))
    throw new Error('No graphics context');
  assert.equal(context.destroyed, false);
  act.view.destroy({ children: true });
  assert.equal(context.destroyed, true);
  assert.equal(sheet.frame('0').destroyed, false);
  sheet.destroy();
});

void test('a staged returned shot unseats the judge’s wig and the loose pieces keep the pose they had on stage', () => {
  const { s, e } = justBeforeShot('officeGoose');
  const { act, sheet } = show('officeGoose');
  const puppet = act.view.children.find((child) => child.label === 'judge');
  const wig = puppet?.children.find((child) => child.label === 'wig');
  if (!wig || !puppet) throw new Error('Missing judge');
  act.update(s, e, s.time);
  const round = act.view.children.find((child) => child.label === 'loaded');
  assert.equal(round?.visible, true);
  assert.equal(round?.x, act.muzzle.x);
  act.fire(s.time);
  assert.equal(round?.visible, false);
  stepOnce(s);
  act.update(s, e, s.time);
  const y = wig.y;
  act.hit(s.time, 'return');
  act.finish(s.time + 0.13);
  assert.ok(y - wig.y > 50, 'wig lift ' + (y - wig.y));
  const parts = act.parts();
  assert.equal(parts.length, puppet.children.length);
  const loose = parts.find((part) => part.texture === sheet.frame('3'));
  if (!loose) throw new Error('No wig among loose pieces');
  close(loose.x, wig.x, 'wig x');
  close(loose.y, wig.y, 'wig y');
  close(loose.width, 134, 'wig width');
  close(loose.height, 134, 'wig height');
  const edge = wig.toGlobal({ x: 67, y: 0 });
  close(loose.x + loose.flip * 67 * Math.cos(loose.rotation), edge.x, 'edge x');
  close(loose.y + loose.flip * 67 * Math.sin(loose.rotation), edge.y, 'edge y');
  act.dispose();
  assert.equal(wig.destroyed, true);
  assert.equal(round?.destroyed, true);
  assert.equal(loose.texture.destroyed, false);
  sheet.destroy();
});

void test('a staged backfire hides the payload and keeps only one shocked face when the diva comes apart', () => {
  const { s, e } = justBeforeShot('diva');
  const { act, sheet } = show('diva');
  act.update(s, e, s.time);
  act.hit(s.time, 'backfire');
  act.finish(s.time + 0.11);
  assert.equal(
    act.view.children.find((c) => c.label === 'loaded')?.visible,
    false,
  );
  const frames = act.parts().map((part) => part.texture.label);
  assert.deepEqual(frames, ['0', '4', '1', '3', '4', '5']);
  act.dispose();
  sheet.destroy();
});
