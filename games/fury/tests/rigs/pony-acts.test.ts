import assert from 'node:assert/strict';
import test from 'node:test';
import { channelAt, createPose } from '../../../../packages/rig/src/index';
import { kickable } from '../../src/sim/combat/kick';
import { applyFury } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryState, Side } from '../../src/sim/types/types';
import { PonyMoves, poseTrail } from '../../src/view/pony/moves';
import { perfectBot, recordFury, stepOnce } from '../support/fury-bot';
import { compiledPony } from './compiled-pony';

/** Steps `s` until `done`, handing each tick to `each`; throws if it never comes. */
function until(
  s: FuryState,
  done: (s: FuryState) => boolean,
  each: (s: FuryState) => void = () => {},
) {
  for (let guard = 0; !done(s); guard += 1) {
    if (guard > 120 * 120) throw new Error('never came');
    stepOnce(s);
    each(s);
  }
}

/** A side nothing can be kicked on, so a tap there whiffs; null when both have one. */
function emptySide(s: FuryState): Side | null {
  const sides: Side[] = [-1, 1];
  return (
    sides.find((side) => !s.enemies.some((e) => kickable(s, e, side))) ?? null
  );
}

/** The acts a perfect run plays from `from` to `to` (ticks) with a hurt landing at tick `hurt`, as [act, first tick] runs. */
function actsOver(from: number, to: number, hurt: (s: FuryState) => boolean) {
  const s = createFury({ seed: 11 });
  const moves = new PonyMoves(compiledPony());
  const act = (action: Parameters<typeof applyFury>[1]) => applyFury(s, action);
  let hitAt: number | null = null;
  const runs: [string | null, number][] = [];
  until(
    s,
    () => s.step >= to,
    (now) => {
      if (hitAt === null && hurt(now)) hitAt = now.time;
      moves.update(now, hitAt);
      const last = runs[runs.length - 1];
      if (now.step >= from && last?.[0] !== moves.act)
        runs.push([moves.act, now.step]);
      perfectBot(now, act);
    },
  );
  return runs;
}

void test('PonyMoves on the last heart stands exhausted, and after three whiffs in a row there it stands dizzy instead, dizzy outranking exhausted', () => {
  const s = createFury({ seed: 11 });
  until(s, () => s.pony.hearts === 1);
  const moves = new PonyMoves(compiledPony());
  moves.update(s, null);
  const before = moves.stance;
  until(
    s,
    () => s.pony.whiffs === 3,
    (now) => {
      const side = emptySide(now);
      if (side !== null && now.time >= now.pony.locks[side])
        applyFury(now, side === -1 ? 'L' : 'R');
    },
  );
  moves.update(s, null);
  assert.deepEqual(
    [
      s.pony.maxHearts,
      s.pony.hearts,
      s.pony.lastKick.grade,
      before,
      moves.stance,
    ],
    [3, 1, 'whiff', 'exhausted', 'dizzy'],
  );
});

void test('PonyMoves hurt on the very tick a perfect run of seed 11 clears its level staggers the pony, then still rears it for victory once the stagger is over', () => {
  const clearAt = recordFury(
    { seed: 11 },
    perfectBot,
    (s) => s.phase === 'clear',
  ).end;
  const runs = actsOver(clearAt - 1, clearAt + 400, (s) => s.phase === 'clear');
  assert.deepEqual(runs, [
    [null, clearAt - 1],
    ['stagger', clearAt],
    ['victory', clearAt + 97],
    [null, clearAt + 97 + 217],
  ]);
});

void test('PonyMoves hurt ten ticks before a perfect run of seed 11 reaches a 10 combo, a callout, staggers the pony and then plays the taunt it earned', () => {
  const tenAt = recordFury(
    { seed: 11 },
    perfectBot,
    (s) => s.tally.combo >= 10,
  ).end;
  const runs = actsOver(tenAt - 20, tenAt + 280, (s) => s.step === tenAt - 10);
  assert.deepEqual(runs, [
    [null, tenAt - 20],
    ['stagger', tenAt - 10],
    ['taunt', tenAt - 10 + 97],
    [null, tenAt - 10 + 97 + 169],
  ]);
});

void test('poseTrail of a pose PonyMoves samples into launches the same at any display rate: drawn on every sim tick or every fourth, 40 ticks into seed 11 its launch poses are equal, moving, and one 1/60 s physics step apart', () => {
  const rig = compiledPony();
  const STANDING = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
  const launchAt = (every: number) => {
    const s = createFury({ seed: 11 });
    const moves = new PonyMoves(rig);
    const p = createPose(rig);
    const unseen = poseTrail(p);
    const drawn = () => {
      moves.update(s, null);
      moves.sample(p);
    };
    for (; s.step < 40; stepOnce(s)) if (s.step % every === 0) drawn();
    drawn();
    const [now, prev] = [createPose(rig), createPose(rig)];
    const dtS = poseTrail(p)?.launch(rig, p, STANDING, now, prev, [0, 0]);
    return { unseen, dtS, now: [...now.world], prev: [...prev.world] };
  };
  const often = launchAt(1);
  const seldom = launchAt(4);
  const moving = often.now.some(
    (v, i) => Math.abs(v - (often.prev[i] ?? 0)) > 1e-6,
  );
  assert.deepEqual(
    [often.unseen, often.dtS, moving, seldom.now, seldom.prev],
    [null, 2 * STEP, true, often.now, often.prev],
  );
});

void test('PonyMoves galloping a second of the first trip of a perfect seed 11 run hands on each footfall on the update whose tick crosses it, and an update with no new tick hands on none', () => {
  const s = createFury({ seed: 11 });
  const act = (action: Parameters<typeof applyFury>[1]) => applyFury(s, action);
  until(
    s,
    () => s.phase === 'travel',
    (now) => perfectBot(now, act),
  );
  const moves = new PonyMoves(compiledPony());
  moves.update(s, null);
  const heard: string[] = [];
  const end = s.step + Math.round(1 / STEP);
  until(
    s,
    () => s.step >= end,
    (now) => {
      moves.update(now, null);
      for (const event of moves.events) heard.push(event.name);
    },
  );
  moves.update(s, null);
  assert.deepEqual(
    [moves.stance, [...new Set(heard)], heard.length, moves.events.length],
    ['gallop', ['footfall'], 12, 0],
  );
});

void test('a one-tick turn during the stagger changes the drawn pose without adding a sideways launch or replaying the stumble', () => {
  const rig = compiledPony();
  const launch = (turned: boolean) => {
    const s = createFury({ seed: 11 });
    const moves = new PonyMoves(rig);
    const pose = createPose(rig);
    moves.update(s, null);
    const heard: string[] = [];
    const now = createPose(rig);
    const prev = createPose(rig);
    const root = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
    let turn: number[] = [];
    for (let tick = 1; tick <= 120; tick++) {
      stepOnce(s);
      moves.update(s, STEP, turned && tick === 11 ? -1 : 1);
      moves.sample(pose);
      for (const cue of moves.events) heard.push(cue.name);
      if (tick === 11) turn = [...pose.local];
      if (tick === 12)
        poseTrail(pose)?.launch(rig, pose, root, now, prev, [0, 0]);
    }
    return { turn, heard, now: [...now.world], prev: [...prev.world] };
  };
  const still = launch(false);
  const turned = launch(true);
  const x = channelAt(rig, 'body', 'x');
  assert.ok((turned.turn[x] ?? 0) > 9);
  assert.ok((still.turn[x] ?? 0) < -9);
  assert.deepEqual(turned.heard, ['stumble']);
  assert.deepEqual(turned.now, still.now);
  assert.deepEqual(turned.prev, still.prev);
});
