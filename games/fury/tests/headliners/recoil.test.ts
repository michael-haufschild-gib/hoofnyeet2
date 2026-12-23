import assert from 'node:assert/strict';
import test from 'node:test';
import {
  POSE_STRIDE,
  skinAttachment,
} from '../../../../packages/rig/src/index';
import { PERCH, wound } from '../../src/sim/combat/blast';
import { flipOver } from '../../src/sim/combat/paths';
import { hasAct } from '../../src/sim/content/bosses';
import { STEP } from '../../src/sim/tuning';
import type { SunDisc } from '../../src/view/fx/sun';
import { HeadlinerPerformance } from '../../src/view/headliners/performance';
import {
  bossBout,
  bossLaunch,
  firstExchange,
  loadBarrel,
} from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';
import { findPerformer, sparringRing } from './rehearsal';

function crossing(stop: number, seed: number, role: 'lead' | 'guest' = 'lead') {
  const { s, host: lead } = bossBout(stop, seed);
  const host =
    role === 'lead'
      ? lead
      : s.enemies.find((e) => e.kind === 'boss' && e !== lead);
  if (!host) assert.fail('Missing guest');
  if (!hasAct(host.actor)) assert.fail(host.actor);
  firstExchange(s, host);
  while (host.ammo && s.step < 300) stepOnce(s);
  assert.equal(host.ammo, 0);
  const span = s.grid.beat * 1.5;
  const at = s.time;
  flipOver(host, at, span, PERCH);
  host.next = at + span;
  const act = new HeadlinerPerformance(host.actor, role === 'guest');
  const draw = (p: number) => act.update(s, host, at + p * span);
  return { act, draw, span, side: host.side, host, s };
}

// Measure a mark on the paint. Many props have a handle at the very edge of the cell.
function part(act: HeadlinerPerformance, name: string, u = 144, v = 144) {
  const { rig, skin, pose } = act;
  const slot = rig.slotIndex.get(name);
  if (slot === undefined) assert.fail(name);
  const cel = skinAttachment(rig, skin, slot, pose.attachment[slot] ?? -1);
  if (cel?.type !== 'region') assert.fail('Hidden ' + name);
  const offset = (rig.slotBone[slot] ?? 0) * POSE_STRIDE;
  const [a = 0, b = 0, c = 0, d = 0, x = 0, y = 0] = pose.world.subarray(
    offset,
    offset + POSE_STRIDE,
  );
  const dx = (u / 288 - cel.pivot[0]) * cel.w;
  const dy = (v / 288 - cel.pivot[1]) * cel.h;
  return {
    pinX: x,
    pinY: y,
    x: x + dx * a + dy * c,
    y: y + dx * b + dy * d,
    width: Math.hypot(a, b),
    facing: Math.sign(a * d - b * c),
    axis: Math.atan2(b, a),
  };
}

void test('a loaded Rent Cock pulls his gloved hand back and dips the trapped shell between shots on either wing at 15 Hz', (t) => {
  const { cast } = sparringRing(t, 290);
  // Two sampling phases of the first wait on Shellac Falls.
  for (const [seed, first, side] of [
    [11, 196, 1],
    [5, 208, -1],
  ] as const) {
    const { s } = bossBout(25, seed);
    const rent = s.enemies.find((e) => e.actor === 'rent');
    if (!rent) assert.fail('Missing Rent Cock');
    loadBarrel(rent);
    assert.equal(rent.side, side);
    cast.update(s, s.time, 0, 290);
    const body = cast.headliner(rent.uid);
    if (!body) assert.fail('Missing guest rig');
    const key = findPerformer(body, 'key');
    const shell = findPerformer(body, 'keyring');
    const gown = findPerformer(body, 'gown');
    const shot = bossLaunch(s, rent);
    assert.equal(shot.actor, 'padlockEgg');
    cast.fire(s, rent.uid, shot.uid);
    const pull = [];
    const dip = [];
    const born = Math.round(rent.born / STEP);
    for (let age = first; age <= first + 48; age += 8) {
      while (s.step < born + age) stepOnce(s);
      cast.update(s, s.time, 8 * STEP, 290);
      assert.equal(rent.d, PERCH);
      assert.equal(shell.visible, true);
      assert.equal(shell.parent, key);
      // Measure the white knuckles and shell against the coat, excluding the whole-body bob.
      pull.push(gown.toLocal({ x: -62, y: -11 }, key).x);
      dip.push(gown.toLocal({ x: 0, y: 0 }, shell).y);
    }
    assert.ok(Math.max(...pull) - Math.min(...pull) > 16, pull.join(', '));
    assert.ok(Math.max(...dip) - Math.min(...dip) > 8, dip.join(', '));
    assert.ok(
      pull.indexOf(Math.max(...pull)) < pull.indexOf(Math.min(...pull)),
    );
    cast.clear();
    assert.equal(shell.destroyed, true);
    assert.equal(key.destroyed, true);
  }
});

const flights = [
  [4, 'pilot', 'saucer', 'udder'],
  [14, 'tongue', 'brim', 'near'],
  [119, 'veil', 'salute', 'coffin'],
] as const;

void test('a hurried airborne turn keeps the face, trunk and throwing arm substantial on every phone frame', () => {
  for (const [stop, ...pieces] of flights) {
    for (const seed of [1, 2]) {
      const { act, draw, span } = crossing(stop, seed);
      for (const stride of [8, 4, 2]) {
        for (let phase = 0; phase < stride; phase++) {
          for (let i = phase; i * STEP <= span; i += stride) {
            draw((i * STEP) / span);
            for (const name of pieces) {
              const { width } = part(act, name);
              assert.ok(width >= 0.65, name + ' narrowed to ' + width);
            }
          }
        }
      }
    }
  }
});

void test('the pilot looks across first, the saucer banks next and the udder completes the turn last', () => {
  const { act, draw } = crossing(4, 11);
  const names = ['pilot', 'saucer', 'udder'];
  const poses = (p: number) => {
    draw(p);
    return names.map((name) => part(act, name).facing);
  };
  const start = poses(0);
  const far = poses(1);
  assert.deepEqual(
    far,
    start.map((dir) => -dir),
  );
  assert.deepEqual(poses(0.42), [far[0], start[1], start[2]]);
  assert.deepEqual(poses(0.58), [far[0], far[1], start[2]]);
});

void test('the clock turns across either rail without letting the mallet slide or either wing jump past its stud', () => {
  for (const seed of [35, 42]) {
    const { act, draw, side } = crossing(24, seed, 'guest');
    assert.equal(side, seed === 35 ? 1 : -1);
    draw(0);
    let last = part(act, 'wing');
    let far = part(act, 'far');
    for (let i = 1; i <= 120; i++) {
      draw(i / 120);
      const wing = part(act, 'wing');
      const back = part(act, 'far');
      const grip = part(act, 'hammer');
      assert.ok(
        Math.hypot(wing.pinX - grip.pinX, wing.pinY - grip.pinY) < 0.01,
      );
      assert.ok(Math.hypot(wing.pinX - last.pinX, wing.pinY - last.pinY) < 3);
      assert.ok(Math.hypot(back.pinX - far.pinX, back.pinY - far.pinY) < 3);
      last = wing;
      far = back;
    }
  }
});

void test('a worn piano crossing either way keeps its lid bolted down and sweeps the fingers over the keys without swapping ends', () => {
  for (const seed of [1, 11]) {
    const { act, draw, host, side } = crossing(2, seed);
    assert.equal(side, seed === 1 ? 1 : -1);
    host.hp = 1;
    draw(0);
    const fingertip = () => part(act, 'hand', 248, 166);
    let last = fingertip();
    for (let i = 1; i <= 120; i++) {
      draw(i / 120);
      const hinge = part(act, 'case', 43, 22);
      const lid = part(act, 'lid');
      assert.ok(Math.hypot(lid.pinX - hinge.x, lid.pinY - hinge.y) < 1);
      const tip = fingertip();
      assert.ok(Math.hypot(tip.x - last.x, tip.y - last.y) < 5);
      last = tip;
    }
  }
});

void test('the film reel and coffin swing through the air without swapping ends in one draw', () => {
  for (const [stop, name] of [
    [14, 'near'],
    [119, 'coffin'],
  ] as const) {
    const { act, draw } = crossing(stop, 11);
    draw(0);
    let prior = part(act, name).axis;
    let sweep = 0;
    for (let i = 1; i <= 120; i++) {
      draw(i / 120);
      const axis = part(act, name).axis;
      const delta = axis - prior;
      const step = Math.atan2(Math.sin(delta), Math.cos(delta));
      assert.ok(Math.abs(step) < 0.16, name + ' turned by ' + step);
      sweep += step;
      prior = axis;
    }
    assert.ok(Math.abs(sweep) > 2.4, name);
  }
});

void test('the painted saucer rim rolls through level instead of reversing its slope when the pilot changes wings', () => {
  const { act, draw } = crossing(4, 11);
  let previous = 0;
  let crossed = false;
  for (let i = 30; i <= 90; i++) {
    draw(i / 120);
    const hull = part(act, 'saucer');
    // Left and right tips sit at (12,115) and (272,174) on the painted cell.
    const slope = Math.tan(
      hull.axis + hull.facing * Math.atan2(59, 260 * hull.width),
    );
    if (i > 30) {
      assert.ok(Math.abs(slope - previous) < 0.06, 'tilt ' + slope);
      if (slope * previous < 0) crossed = true;
    }
    previous = slope;
  }
  assert.equal(crossed, true);
});

void test('Blue sweeps both hands under the grin as the coffin swings past his face in either direction', () => {
  for (const seed of [1, 2]) {
    const { act, draw, side } = crossing(119, seed);
    assert.equal(side, seed === 1 ? -1 : 1);
    for (let i = 8; i <= 12; i++) {
      draw(i / 20);
      const left = part(act, 'salute');
      const right = part(act, 'knuckles');
      // The grin sits 52 px below the centre of a 420 px disc.
      const grin = -201 + 52;
      assert.ok(left.y > grin + 19, 'salute at ' + left.y);
      assert.ok(right.y > grin + 19, 'knuckles at ' + right.y);
    }
  }
});

function sunlight(disc: SunDisc['view']) {
  const group: unknown = disc.shader?.resources.solar;
  if (!group || typeof group !== 'object' || !('uniforms' in group))
    assert.fail('Missing solar surface');
  const u = group.uniforms;
  if (
    !u ||
    typeof u !== 'object' ||
    !('uSun' in u) ||
    !(u.uSun instanceof Float32Array)
  )
    assert.fail('Missing solar colours');
  return u.uSun;
}

void test('only the Blue Bastard has a dark rim and his rolling face keeps its full diameter at the apex', (t) => {
  const { cast } = sparringRing(t, 290);
  for (const [stop, cold, ink] of [
    [11, 0, 0],
    [35, 1, 0],
    [119, 1, 1],
  ] as const) {
    const { s, host, span } = crossing(stop, 11);
    cast.clear();
    for (const p of [0.25, 0.5, 0.75]) {
      cast.update(s, s.time + p * span, 0, 290);
      const body = cast.headliner(host.uid);
      if (!body) assert.fail(host.actor);
      const face = findPerformer(body, 'solar-disc');
      if (!solarFace(face)) assert.fail('Missing surface on ' + host.actor);
      assert.deepEqual([...sunlight(face).subarray(1)], [cold, ink]);
      if (host.actor !== 'blueSun') continue;
      assert.equal(face.scale.x, 420);
      assert.equal(face.scale.y, 420);
      assert.ok(Math.abs(Math.hypot(face.x, face.y + 125) - 76) < 0.01);
      assert.ok(
        Math.abs(face.rotation - host.side * Math.sin(p * Math.PI * 2) * 0.22) <
          0.001,
      );
    }
  }
});

function solarFace(
  child: ReturnType<typeof findPerformer>,
): child is SunDisc['view'] {
  return 'shader' in child && 'geometry' in child;
}

void test('a wing change on a returning throw keeps the moving bullseye and the painted grip continuous', () => {
  for (const [stop, head, , grip] of flights) {
    const { act, draw } = crossing(stop, 11);
    const eye = { x: 0, y: 0 };
    const hand = { x: 0, y: 0 };
    let face = part(act, head);
    for (let i = 0; i <= 240; i++) {
      const flank = { ...act.contact };
      draw(i / 240);
      const prior = { ...eye };
      act.aim(eye);
      const next = part(act, grip);
      const look = part(act, head);
      if (i) {
        assert.ok(Math.hypot(eye.x - prior.x, eye.y - prior.y) < 4, grip);
        assert.ok(Math.hypot(look.x - face.x, look.y - face.y) < 4, head);
        assert.ok(Math.hypot(next.x - hand.x, next.y - hand.y) < 6, grip);
        assert.ok(
          Math.hypot(act.contact.x - flank.x, act.contact.y - flank.y) < 7,
          grip,
        );
      }
      hand.x = next.x;
      hand.y = next.y;
      face = look;
    }
  }
});

void test('a blast without a hoof signal earns one full recoil from each headliner and settles back into its wounded idle', () => {
  for (let stop = 0; stop < 36; stop++) {
    const { s, host } = bossBout(stop);
    if (!hasAct(host.actor)) assert.fail(host.actor);
    firstExchange(s, host);
    const watching = new HeadlinerPerformance(host.actor);
    const late = new HeadlinerPerformance(host.actor);
    watching.update(s, host, s.time);
    stepOnce(s);
    assert.equal(wound(s, host, 2, 'blast', 'good'), false);
    assert.equal(host.hp, host.maxHp - 2);
    watching.update(s, host, s.time);
    for (const elapsed of [0.13, 0.45]) {
      const time = s.time + elapsed;
      watching.update(s, host, time);
      late.update(s, host, time);
      if (elapsed < 0.2)
        assert.notDeepEqual(watching.pose.local, late.pose.local, host.actor);
      else assert.deepEqual(watching.pose.local, late.pose.local, host.actor);
    }
  }
});

void test('a held hoof arriving before a slow frame keeps its authored pose and does not react twice to the same point of damage', () => {
  const { s, host } = bossBout(1);
  bossLaunch(s, host);
  const act = new HeadlinerPerformance('jaws');
  const expected = new HeadlinerPerformance('jaws');
  act.update(s, host, s.time);
  stepOnce(s);
  act.hit(s.time, 'hoof');
  expected.hit(s.time, 'hoof');
  wound(s, host, 1, 'kick', 'perfect');
  for (let i = 0; i < 17; i++) stepOnce(s);
  act.update(s, host, s.time + STEP);
  expected.update(s, host, s.time + STEP);
  assert.deepEqual(act.pose.local, expected.pose.local);
});
