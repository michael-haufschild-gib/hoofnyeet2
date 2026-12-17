import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPose,
  type Key,
  type Pose,
  playClip,
  type RigDef,
  sample,
  type Track,
} from '../src/index.ts';
import { ARM, channel, compiled, near, shown } from './fixtures/arm.ts';
import { MINI } from './fixtures/mini.ts';

const mini = compiled(MINI);

/** MINI's kick sampled at clip time `t`. */
function kickAt(t: number): Pose {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'kick').time = t;
  const p = createPose(mini);
  sample(mini, tracks, 0, p);
  return p;
}

/** The arm rig with one clip 'curve': the hand's rotation keyed 0 to 1 over 1 s along `curve`. */
function curved(curve: Key<number>['curve']) {
  const def: RigDef = {
    ...ARM,
    clips: {
      curve: {
        duration: 1,
        timelines: [
          {
            kind: 'rotate',
            bone: 'hand',
            keys: [
              { t: 0, v: 0, ...(curve === undefined ? {} : { curve }) },
              { t: 1, v: 1 },
            ],
          },
        ],
      },
    },
  };
  const r = compiled(def);
  return (t: number): number => {
    const tracks: Track[] = [];
    playClip(tracks, 0, 'curve').time = t;
    const p = createPose(r);
    sample(r, tracks, 0, p);
    return near(channel(r, p, 'hand', 'rotate'));
  };
}

const FRACTIONS = [0, 0.1, 0.25, 0.5, 0.9, 1];

void test('a key without a curve and a linear key move the value at constant speed: 0.1 at 0.1 s through 1 at 1 s', () => {
  assert.deepEqual(
    [FRACTIONS.map(curved(undefined)), FRACTIONS.map(curved('linear'))],
    [FRACTIONS, FRACTIONS],
  );
});

void test('a stepped key holds its value until the next key: 0 from 0 s up to 0.9 s, then 1 at 1 s', () => {
  assert.deepEqual(FRACTIONS.map(curved('stepped')), [0, 0, 0, 0, 0, 1]);
});

void test('a bezier key with handles (1/3, 0) and (2/3, 1) follows smoothstep 3u^2 - 2u^3 at every fraction to 9 decimals', () => {
  assert.deepEqual(
    FRACTIONS.map(curved([1 / 3, 0, 2 / 3, 1])),
    FRACTIONS.map((u) => near(u * u * (3 - 2 * u))),
  );
});

void test('a bezier key whose y handles are 1.5 overshoots the next key, reaching 1.25 halfway, where x = 0.5 at parameter 0.5', () => {
  assert.deepEqual(curved([0.5, 1.5, 0.5, 1.5])(0.5), 1.25);
});

void test('the CSS ease bezier (0.25, 0.1, 0.25, 1) reads 0.802403388 halfway, as browsers ease a transition', () => {
  assert.deepEqual(curved([0.25, 0.1, 0.25, 1])(0.5), 0.802403388);
});

void test('MINI kick at 0.25 s eases the hip turn halfway along its symmetric bezier to 1.5 + 0.6 and its scaleX to 1.2 x 1.05', () => {
  const p = kickAt(0.25);
  assert.deepEqual(
    [
      near(channel(mini, p, 'hip', 'rotate')),
      near(channel(mini, p, 'hip', 'scaleX')),
    ],
    [2.1, 1.26],
  );
});

void test('MINI kick holds a channel at its first key before it and at its last key after it: knee shear 0.15 at 0 s, hip scaleX 1.32 at 0.75 s', () => {
  assert.deepEqual(
    [
      near(channel(mini, kickAt(0), 'knee', 'shearX')),
      near(channel(mini, kickAt(0.75), 'hip', 'scaleX')),
    ],
    [0.15, 1.32],
  );
});

void test('MINI kick keeps the knee at x 20 through its stepped key until 1 s, where it reaches 20 + 2, and y at its setup 0 throughout', () => {
  assert.deepEqual(
    [0, 0.99, 1].map((t) => [
      near(channel(mini, kickAt(t), 'knee', 'x')),
      near(channel(mini, kickAt(t), 'knee', 'y')),
    ]),
    [
      [20, 0],
      [20, 0],
      [22, 0],
    ],
  );
});

void test('MINI kick blends the shin tint byte by byte, 0xffffffff to 0xff000080, rounding to 0xff8080c0 at 0.5 s', () => {
  assert.deepEqual(
    [kickAt(0).rgba[1], kickAt(0.5).rgba[1], kickAt(1).rgba[1]],
    [0xffffffff, 0xff8080c0, 0xff000080],
  );
});

void test('MINI kick shows the shin until its 0.9 s key hides it, and draws the shin first until the 1 s key restores the setup order', () => {
  const [early, late, end] = [0.5, 0.95, 1].map(kickAt);
  assert.deepEqual(
    [
      shown(mini, early ?? createPose(mini)),
      shown(mini, late ?? createPose(mini)),
      [...(early?.order ?? [])],
      [...(end?.order ?? [])],
    ],
    [
      ['thigh', 'shin', 'tip'],
      ['thigh', 'none', 'tip'],
      [1, 0, 2],
      [0, 1, 2],
    ],
  );
});

void test('compileRig flattens MINI kick into six bone channels, one tint, one attachment and two draw orders, each channel found by its pose index', () => {
  const kick = mini.clips.get('kick');
  const hip = (mini.boneIndex.get('hip') ?? -1) * 6;
  assert.deepEqual(
    [
      kick?.channels.length,
      kick?.tints.length,
      kick?.attachments.length,
      kick?.orders.length,
      kick?.channelOf[hip + 2],
      kick?.channelOf[hip],
      mini.clips.get('idle')?.duration,
    ],
    [6, 1, 1, 2, 0, -1, 0],
  );
});
