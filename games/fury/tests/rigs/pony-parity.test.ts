import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { dmath } from '../../../../packages/core/src/index';
import {
  type Affine,
  channelAt,
  composeSkin,
  createPose,
  type Pose,
  type Rig,
  type Skin,
  setupPose,
  skinAttachment,
  solveWorld,
} from '../../../../packages/rig/src/index';
import { compiledPony } from './compiled-pony';
import { type PonyPoseInput, ponyPoseLayer } from '../../src/rigs/pony-layer';

/** games/fury/tests/fixtures/pony-pose-trace.json: PonyView recorded in chromium at a fixed step. */
interface Recording {
  readonly grid: { readonly beat: number; readonly zero: number };
  readonly kicks: readonly {
    readonly frame: number;
    readonly grade: 'good' | 'perfect';
    readonly y: number;
  }[];
  readonly frames: readonly {
    readonly t: number;
    readonly facing: number;
    /** The rig container: x, y, rotation, scale x, scale y. */
    readonly rig: readonly [number, number, number, number, number];
    /** Each sprite in the container: x, y, rotation, width, height, texture. */
    readonly parts: Readonly<
      Record<string, readonly [number, number, number, number, number, string]>
    >;
  }[];
}

const recording: Recording = JSON.parse(
  readFileSync(
    new URL('../fixtures/pony-pose-trace.json', import.meta.url),
    'utf8',
  ),
);

/** A Pixi container's transform as an Affine: translate, rotate, then scale. */
function placement(
  x: number,
  y: number,
  turn: number,
  sx: number,
  sy: number,
): Affine {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return { a: cos * sx, b: sin * sx, c: -sin * sy, d: cos * sy, tx: x, ty: y };
}

/** `outer` applied after `inner`. */
function then(outer: Affine, inner: Affine): Affine {
  return {
    a: outer.a * inner.a + outer.c * inner.b,
    b: outer.b * inner.a + outer.d * inner.b,
    c: outer.a * inner.c + outer.c * inner.d,
    d: outer.b * inner.c + outer.d * inner.d,
    tx: outer.a * inner.tx + outer.c * inner.ty + outer.tx,
    ty: outer.b * inner.tx + outer.d * inner.ty + outer.ty,
  };
}

/** The layer's input at recorded frame `index`: a fresh pony, its last kick the latest one at or before it. */
function inputAt(index: number): PonyPoseInput {
  const time = recording.frames[index]?.t ?? 0;
  const last = recording.kicks.filter((kick) => kick.frame <= index).at(-1);
  const kick =
    last === undefined
      ? null
      : {
          at: recording.frames[last.frame]?.t ?? 0,
          grade: last.grade,
          y: last.y,
        };
  return {
    time,
    kick,
    hitAt: null,
    rampage: false,
    swagger: 0,
    cool: false,
    lastHeart: false,
  };
}

/** PonyView's beat squash, which the recording holds and the rig leaves out by directive. */
function beatSquash(r: Rig, p: Pose, time: number) {
  const beats = (time - recording.grid.zero) / recording.grid.beat;
  const pulse = dmath.exp(-(beats - Math.floor(beats)) * 5);
  const at = (channel: 'y' | 'scaleX' | 'scaleY') =>
    channelAt(r, 'body', channel);
  p.local[at('y')] = (p.local[at('y')] ?? 0) + pulse * 3;
  p.local[at('scaleX')] = (p.local[at('scaleX')] ?? 1) * (1 + pulse * 0.03);
  p.local[at('scaleY')] = (p.local[at('scaleY')] ?? 1) * (1 - pulse * 0.05);
}

/** Bone `bone`'s solved world matrix. */
function worldOf(p: Pose, bone: number): Affine {
  const [a = 0, b = 0, c = 0, d = 0, tx = 0, ty = 0] = p.world.subarray(
    bone * 6,
    bone * 6 + 6,
  );
  return { a, b, c, d, tx, ty };
}

/** What slot `slot` shows in the default skin, and where its image's unit square lands in the world. */
function imageOf(
  r: Rig,
  skin: Skin,
  p: Pose,
  slot: number,
): { name: string; m: Affine } {
  const shown = p.attachment[slot] ?? -1;
  const image = skinAttachment(r, skin, slot, shown);
  if (image?.type !== 'region')
    throw new Error(`slot ${r.slots[slot]} draws no image`);
  const placed = placement(image.x, image.y, image.rotation, image.w, image.h);
  return {
    name: r.attachments[shown] ?? 'none',
    m: then(worldOf(p, r.slotBone[slot] ?? 0), placed),
  };
}

function gaps(got: Affine, want: Affine): number[] {
  return [
    got.a - want.a,
    got.b - want.b,
    got.c - want.c,
    got.d - want.d,
    got.tx - want.tx,
    got.ty - want.ty,
  ];
}

void test('the pony rig plus its live layer and PonyView beat squash matches all 90 recorded frames at rest, through a low good kick and a high perfect one and the turn between, within 1e-6', () => {
  const r = compiledPony();
  const skin = composeSkin(r, ['default']);
  const layer = ponyPoseLayer(r);
  const p = createPose(r);
  const body = (r.boneIndex.get('body') ?? 0) * 6;
  const off: string[] = [];
  const shown: string[] = [];
  let checked = 0;
  recording.frames.forEach((frame, index) => {
    setupPose(r, p);
    layer(r, p, inputAt(index));
    beatSquash(r, p, frame.t);
    solveWorld(r, p, { a: frame.facing, b: 0, c: 0, d: 1, tx: 0, ty: 0 });
    const container = then(
      { a: frame.facing, b: 0, c: 0, d: 1, tx: 0, ty: 0 },
      placement(...frame.rig),
    );
    frame.rig.forEach((want, k) => {
      checked += 1;
      if (Math.abs((p.local[body + k] ?? 0) - want) > 1e-6)
        off.push(`frame ${index} body channel ${k}`);
    });
    r.slots.forEach((slot, s) => {
      const [x = 0, y = 0, turn = 0, w = 0, h = 0, texture = ''] =
        frame.parts[slot] ?? [];
      const got = imageOf(r, skin, p, s);
      shown.push(
        got.name === texture
          ? 'same'
          : `frame ${index} ${slot}: ${got.name}, recorded ${texture}`,
      );
      gaps(got.m, then(container, placement(x, y, turn, w, h))).forEach(
        (gap, k) => {
          checked += 1;
          if (Math.abs(gap) > 1e-6)
            off.push(`frame ${index} ${slot} matrix ${k} off by ${gap}`);
        },
      );
    });
  });
  assert.deepEqual(off, []);
  assert.deepEqual(
    shown,
    Array.from({ length: 90 * 7 }, () => 'same'),
  );
  assert.equal(checked, 90 * (5 + 7 * 6));
});

void test('the pony at rest through two whole beats keeps its body at scale 1 and its height to within 1e-9, since only the dropped beat squash followed the beat', () => {
  const r = compiledPony();
  const layer = ponyPoseLayer(r);
  const p = createPose(r);
  const body = (r.boneIndex.get('body') ?? 0) * 6;
  const seen = new Set<string>();
  for (let tick = 0; tick < 120; tick += 1) {
    setupPose(r, p);
    layer(r, p, { ...inputAt(0), time: tick / 60 });
    seen.add(
      [p.local[body + 1], p.local[body + 3], p.local[body + 4]]
        .map((v) => (v ?? 0).toFixed(9))
        .join(' '),
    );
  }
  assert.deepEqual([...seen], ['-57.000000000 1.000000000 1.000000000']);
});
