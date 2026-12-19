import assert from 'node:assert/strict';
import test from 'node:test';
import {
  channelAt,
  type ClipDef,
  createPose,
  type Pose,
  POSE_STRIDE,
  slotAt,
  solveSocket,
} from '../../../../packages/rig/src/index';
import { PONY } from '../../src/rigs/pony';
import { ponyGround } from '../../src/rigs/pony-ground';
import { PONY_KICKS } from '../../src/rigs/pony-kicks';
import { ponyPoseLayer } from '../../src/rigs/pony-layer';
import { ASSQUAKE_DROP, PONY_SPECIALS } from '../../src/rigs/pony-specials';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { ENCORES } from '../../src/sim/types/special';
import { type FuryAction, furySim } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { CONTACT, STEP, STRIKE } from '../../src/sim/tuning';
import type { FuryEvent, Side } from '../../src/sim/types/types';
import { extraTargets, poseExtras } from '../../src/view/pony/extras';
import { PonyMoves } from '../../src/view/pony/moves';
import { marchingSheep } from '../combat/entrants';
import { compiledPony } from './compiled-pony';

const rig = compiledPony();
const layer = ponyPoseLayer(rig);
const ground = ponyGround(rig);
const extras = extraTargets(rig);
const FEET = ['backLeg1', 'backLeg2', 'frontLeg1', 'frontLeg2'];

function attachment(p: Pose, slot: string) {
  return rig.attachments[p.attachment[slotAt(rig, slot)] ?? -1] ?? '';
}

/** Measure the visible sole from the actual attachment, including bent knees. */
function sole(p: Pose, name: string) {
  const o = (rig.boneIndex.get(name) ?? 0) * POSE_STRIDE;
  const pic = PONY.skins.default?.[name]?.[attachment(p, name)];
  if (pic?.type !== 'region') throw new Error('missing leg ' + name);
  const length = (0.985 - pic.pivot[1]) * pic.h;
  return {
    x: (p.world[o + 4] ?? 0) + (p.world[o] ?? 0) * length,
    y: (p.world[o + 5] ?? 0) + (p.world[o + 1] ?? 0) * length,
  };
}

/** An actual wave with a distant sheep keeping the lane open between taps. */
function fight() {
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  marchingSheep(s, 6, -1);
  const moves = new PonyMoves(rig);
  const p = createPose(rig);
  let hitAt: number | null = null;
  let hitSide: Side = 1;
  const step = (...inputs: FuryAction[]) => {
    const out: FuryEvent[] = [];
    furySim.step(s, inputs, out);
    for (const ev of out) {
      if (ev.type === 'kick' || ev.type === 'super') moves.attacks.kick(s, ev);
      if (ev.type === 'hurt') {
        hitAt = s.time;
        hitSide = ev.side;
      }
    }
    return out;
  };
  const draw = () => {
    moves.update(s, hitAt, hitSide);
    moves.sample(p);
    layer(rig, p, {
      time: s.time,
      kick: null,
      hitAt,
      hitSide,
      rampage: false,
      swagger: 0,
      cool: false,
      lastHeart: false,
    });
    poseExtras(extras, p, { spin: 0, lift: 0 });
    ground(p, s.meter.special?.id === 'quake');
  };
  draw();
  return { s, p, step, draw };
}

function blast(
  side: Side,
  aim: 'good' | 'high' | 'perfect' | 'miss' | 'super',
) {
  const { s, p, step, draw } = fight();
  if (aim === 'super') s.meter.armed = true;
  else if (aim !== 'miss') {
    const target = marchingSheep(s, aim === 'good' ? 0.15 : STEP, side);
    if (aim === 'high') target.path = { type: 'swoop' };
  }
  step(side === -1 ? 'L' : 'R');
  draw();
  const name = 'backLeg2';
  const contact = -sole(p, name).x;
  for (let i = 0; i < 5; i += 1) step();
  draw();
  const top = sole(p, name);
  const face = attachment(p, 'head');
  for (let i = 0; i < 9; i += 1) step();
  draw();
  const tucked = attachment(p, name);
  for (let i = 0; i < 25; i += 1) step();
  draw();
  return { contact, top, face, tucked, end: attachment(p, name) };
}

void test('Hoof and Yeet connect on the input tick, throw high at flyers, fold each knee and release it back to standing', () => {
  for (const side of [-1, 1] as const) {
    const low = blast(side, 'good');
    const high = blast(side, 'high');
    const miss = blast(side, 'miss');
    const clean = blast(side, 'perfect');
    const auto = blast(side, 'super');
    assert.deepEqual(
      [low.face, clean.face, high.face, miss.face, auto.face],
      ['face:smirk', 'face:grin', 'face:grin', 'face:wail', 'face:feral'],
    );
    for (const kick of [low, high, miss, clean, auto]) {
      assert.ok(kick.contact > CONTACT + 14);
      assert.ok(-kick.top.x > STRIKE);
      assert.deepEqual([kick.tucked, kick.end], ['bentLeg', 'straightLeg']);
    }
    assert.ok(high.top.y < low.top.y - 30);
    assert.ok(clean.top.y < low.top.y - 4);
  }
});

void test('opposite taps on the same tick start a flying split with both heels out in either input order', () => {
  const positions = (first: 'L' | 'R') => {
    const { p, step, draw } = fight();
    step(first, first === 'R' ? 'L' : 'R');
    draw();
    const reach = [sole(p, 'backLeg2').x, sole(p, 'backLeg1').x];
    assert.equal(attachment(p, 'frontLeg1'), 'bentLeg');
    assert.equal(attachment(p, 'frontLeg2'), 'bentLeg');
    for (let i = 0; i < 8; i += 1) step();
    draw();
    assert.ok((reach[0] ?? 0) < -44);
    assert.ok((reach[1] ?? 0) > 44);
    assert.ok((p.local[channelAt(rig, 'body', 'y')] ?? 0) < -90);
    assert.equal(attachment(p, 'head'), 'face:strain');
    return [...reach, ...p.world];
  };
  assert.deepEqual(positions('L'), positions('R'));
});

void test('at 12 alternating taps per second each impulse reaches its lane on the first draw at 30, 60 and 120 Hz without narrowing the pony', () => {
  for (const period of [1, 2, 4]) {
    const { s, step, draw, p } = fight();
    const sides: Side[] = [];
    const reach: number[] = [];
    const scales = new Set<number>();
    let pending: Side | null = null;
    while (s.step < 200) {
      const events =
        s.step % 10 === 0 ? step(s.step % 20 === 0 ? 'R' : 'L') : step();
      for (const ev of events) if (ev.type === 'kick') pending = ev.side;
      if (s.step % period !== 0) continue;
      draw();
      scales.add(p.local[channelAt(rig, 'body', 'scaleX')] ?? 0);
      if (pending !== null) {
        reach.push(-sole(p, 'backLeg2').x);
        sides.push(pending);
        pending = null;
      }
    }
    assert.deepEqual(
      sides,
      Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? 1 : -1)),
    );
    assert.ok(Math.min(...reach) >= CONTACT);
    assert.deepEqual([...scales], [1]);
  }
});

void test('the special tracks end with their actual attacks and all combat channels preserve scale and tint', () => {
  for (const move of ['quake', 'dung', 'copter', ...ENCORES] as const) {
    assert.ok(
      Math.abs(PONY_SPECIALS[move].duration - SPECIAL_TICKS[move] * STEP) <
        1e-9,
    );
  }
  const clips: ClipDef[] = [
    ...Object.values(PONY_SPECIALS),
    ...Object.values(PONY_KICKS),
  ];
  const kinds = clips.flatMap((clip) =>
    clip.timelines.map((line) => line.kind),
  );
  assert.deepEqual([...new Set(kinds)].sort(), [
    'attachment',
    'rotate',
    'x',
    'y',
  ]);
});

void test('Assquake sits on tick 39 under alternating whiffs, its rear hoof stays clear of the floor and the hats stay attached', () => {
  assert.equal(ASSQUAKE_DROP * SPECIAL_TICKS.quake, 39);
  const { p, s, step, draw } = fight();
  const heights: number[] = [];
  const hats = new Float64Array(POSE_STRIDE);
  const head = (rig.boneIndex.get('head') ?? 0) * POSE_STRIDE;
  let error = 0;
  let depth = -100;
  s.tally.hits = 20;
  s.tally.drawnSpecial = 'quake';
  for (let tick = 0; tick <= SPECIAL_TICKS.quake; tick += 1) {
    if (tick === 0) step('S', 'R');
    else if (tick % 10 === 0) step(tick % 20 === 0 ? 'R' : 'L');
    else step();
    draw();
    solveSocket(rig, p, 'hats', hats);
    const dx = (hats[4] ?? 0) - (p.world[head + 4] ?? 0);
    const dy = (hats[5] ?? 0) - (p.world[head + 5] ?? 0);
    error = Math.max(error, Math.abs(Math.hypot(dx, dy) - Math.hypot(6, 30)));
    for (const foot of FEET) depth = Math.max(depth, sole(p, foot).y);
    if ([0, 20, 39, 43, 51].includes(tick))
      heights.push(Math.round(p.local[channelAt(rig, 'body', 'y')] ?? 0));
  }
  assert.deepEqual(heights, [-53, -135, -41, -41, -79]);
  assert.ok(error < 1e-8);
  assert.ok(depth <= 1);
  assert.equal(s.meter.special, undefined);
});

void test('Dung Fu lets a new tap buck the shoulders and neck without interrupting the crane stance', () => {
  const strike = fight();
  const hold = fight();
  for (const act of [strike, hold]) {
    act.s.tally.hits = 40;
    act.s.tally.drawnSpecial = 'dung';
    act.s.tally.lastSpecial = { uses: 1, atHit: 20 };
    act.step('S');
    while (act.s.step < 48) act.step();
  }
  const angle = (bone: string) => {
    const i = channelAt(rig, bone, 'rotate');
    return (strike.p.local[i] ?? 0) - (hold.p.local[i] ?? 0);
  };
  for (let tick = 0; tick <= 21; tick++) {
    if (tick === 0) strike.step('R');
    else strike.step();
    hold.step();
    strike.draw();
    hold.draw();
    if (tick === 4) {
      assert.ok(angle('body') > 0.1);
      assert.ok(angle('head') < -0.15);
      assert.equal(attachment(strike.p, 'head'), 'face:bubble');
    }
    for (const foot of FEET) assert.ok(sole(strike.p, foot).y <= 1);
  }
  assert.equal(angle('body'), 0);
  assert.equal(angle('head'), 0);
});

void test('Dung Fu and Meat Copter change faces and strike with distinct limbs while their attacks are active', () => {
  function faces(uses: number, ticks: readonly number[]) {
    const { p, s, step, draw } = fight();
    s.tally.hits = (uses + 1) * 20;
    s.tally.drawnSpecial = uses === 1 ? 'dung' : 'copter';
    s.tally.lastSpecial = { uses, atHit: uses * 20 };
    step('S');
    const sequence = [];
    for (const tick of ticks) {
      while (s.step <= tick) step();
      draw();
      sequence.push(attachment(p, 'head'));
      if (tick === 22) assert.ok(sole(p, 'frontLeg2').x > 80);
      if (tick === 49) assert.ok(sole(p, 'backLeg2').x < -85);
    }
    return sequence;
  }
  assert.deepEqual(faces(1, [0, 22, 57, 89, 114]), [
    'face:feral',
    'face:feral',
    'face:bubble',
    'face:cackle',
    'head',
  ]);
  assert.deepEqual(faces(2, [0, 49, 96, 139, 156]), [
    'face:strain',
    'face:feral',
    'face:cackle',
    'face:spiral',
    'head',
  ]);
});

void test('damage from either lane knocks the body away, dazes the pony and keeps the soles above the track', () => {
  for (const side of [-1, 1] as const) {
    const { s, step, p, draw } = fight();
    marchingSheep(s, -0.3, side);
    const events = step();
    assert.deepEqual(
      events.filter((ev) => ev.type === 'hurt').map((ev) => ev.side),
      [side],
    );
    draw();
    assert.equal(attachment(p, 'head'), 'face:singed');
    let deepest = -100;
    for (let i = 1; i <= 32; i += 1) {
      step();
      draw();
      if (i === 11)
        assert.ok((p.local[channelAt(rig, 'body', 'x')] ?? 0) * side < -9);
      for (const foot of FEET) deepest = Math.max(deepest, sole(p, foot).y);
    }
    assert.equal(attachment(p, 'head'), 'face:spiral');
    assert.ok(deepest <= 1);
  }
});

void test('a perfect third combo kick lifts both pairs of feet without tearing the tail off its root', () => {
  const { p, s, step, draw } = fight();
  s.tally.combo = 2;
  marchingSheep(s, STEP, -1);
  step('L');
  const body = (rig.boneIndex.get('body') ?? 0) * POSE_STRIDE;
  const tail = (rig.boneIndex.get('tail') ?? 0) * POSE_STRIDE;
  const point = (o: number, i: number, x: number, y: number) =>
    (p.world[o + i] ?? 0) * x +
    (p.world[o + i + 2] ?? 0) * y +
    (p.world[o + i + 4] ?? 0);
  let drift = 0;
  for (let tick = 0; tick <= 48; tick += 1) {
    draw();
    if (tick === 11) {
      assert.ok((p.world[body + 5] ?? 0) < -89);
      assert.ok(Math.max(...FEET.map((leg) => sole(p, leg).y)) < -15);
    }
    for (const axis of [0, 1]) {
      const error = point(tail, axis, 16, -16) - point(body, axis, -47, -17);
      drift = Math.max(drift, Math.abs(error));
    }
    step();
  }
  assert.equal(s.tally.combo, 3);
  assert.ok(drift < 1e-8);
});
