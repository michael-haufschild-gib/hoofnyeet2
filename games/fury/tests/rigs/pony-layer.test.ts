import assert from 'node:assert/strict';
import test from 'node:test';
import {
  channelAt,
  createPose,
  playClip,
  type Pose,
  type Rig,
  sample,
  setupPose,
  type Track,
} from '../../../../packages/rig/src/index';
import { PONY_BODY_Y } from '../../src/rigs/pony';
import {
  PONY_FLINCH_TIME,
  type PonyPoseInput,
  ponyPoseLayer,
} from '../../src/rigs/pony-layer';
import { compiledPony } from './compiled-pony';

const CALM: PonyPoseInput = {
  time: 10,
  kick: null,
  hitAt: null,
  rampage: false,
  swagger: 0,
  cool: false,
  lastHeart: false,
};

/** The pose the layer gives `input` over the setup pose, or over a move `moveAt` seconds in. */
function posed(
  r: Rig,
  input: PonyPoseInput,
  move?: { name: 'victory'; at: number },
): Pose {
  const p = createPose(r);
  if (move === undefined) setupPose(r, p);
  else {
    const tracks: Track[] = [];
    playClip(tracks, 0, move.name).time = move.at;
    sample(r, tracks, 0, p);
  }
  ponyPoseLayer(r)(r, p, input);
  return p;
}

function headOf(r: Rig, p: Pose): string {
  return (
    r.attachments[p.attachment[r.slotIndex.get('head') ?? -1] ?? -1] ?? 'hidden'
  );
}

void test('a hit reels the pony back 0.3 rad with its singed face, half that halfway through the 0.45 s flinch, and upright with its own head once it ends', () => {
  const r = compiledPony();
  const rotate = channelAt(r, 'body', 'rotate');
  const reel = [0, PONY_FLINCH_TIME / 2, PONY_FLINCH_TIME + 0.05].map(
    (after) => {
      const p = posed(r, { ...CALM, time: 1 + after, hitAt: 1 });
      return [(p.local[rotate] ?? 0).toFixed(6), headOf(r, p)];
    },
  );
  assert.deepEqual(reel, [
    ['-0.300000', 'face:singed'],
    ['-0.150000', 'face:singed'],
    ['0.000000', 'head'],
  ]);
});

void test('the full rampage swagger grows the pony 1.2 times from its hooves up: body scale 1.2 and its centre 1.2 times as high', () => {
  const r = compiledPony();
  const p = posed(r, { ...CALM, rampage: true, swagger: 1 });
  const body = ['scaleX', 'scaleY', 'y'] as const;
  assert.deepEqual(
    body.map((channel) =>
      (p.local[channelAt(r, 'body', channel)] ?? 0).toFixed(6),
    ),
    ['1.200000', '1.200000', (PONY_BODY_Y * 1.2).toFixed(6)],
  );
});

void test('the pony head follows PonyView order: singed over shades over a fresh wail over cool shades over a perfect grin over the last-heart face over offended', () => {
  const r = compiledPony();
  const kick = (grade: 'whiff' | 'good' | 'perfect', ago: number) => ({
    at: CALM.time - ago,
    grade,
    y: 0,
  });
  const cases: PonyPoseInput[] = [
    { ...CALM, hitAt: CALM.time - 0.1, rampage: true },
    { ...CALM, rampage: true, kick: kick('whiff', 0.1) },
    { ...CALM, cool: true, kick: kick('whiff', 0.1) },
    { ...CALM, kick: kick('whiff', 0.6) },
    { ...CALM, cool: true, kick: kick('perfect', 0.1) },
    { ...CALM, lastHeart: true, kick: kick('perfect', 0.1) },
    { ...CALM, lastHeart: true, kick: kick('good', 0.1) },
    { ...CALM, kick: kick('good', 0.1) },
    { ...CALM, kick: kick('good', 0.31) },
  ];
  assert.deepEqual(
    cases.map((input) => headOf(r, posed(r, input))),
    [
      'face:singed',
      'face:shades',
      'face:wail',
      'head',
      'face:shades',
      'face:grin',
      'face:spring',
      'offended-head',
      'head',
    ],
  );
});

void test('over the victory move the layer keeps the move grin when nothing calls for a face, and puts the rampage shades over it', () => {
  const r = compiledPony();
  const peak = { name: 'victory', at: 0.9 } as const;
  assert.deepEqual(
    [
      headOf(r, posed(r, CALM, peak)),
      headOf(r, posed(r, { ...CALM, rampage: true }, peak)),
    ],
    ['face:grin', 'face:shades'],
  );
});

void test('a pony layer built for one compiled pony refuses to pose another with a RangeError that says to build one per rig', () => {
  const mine = compiledPony();
  const other = compiledPony();
  const layer = ponyPoseLayer(mine);
  assert.throws(() => layer(other, createPose(other), CALM), {
    name: 'RangeError',
    message:
      "ponyPoseLayer was built for rig 'pony', not 'pony': build one per rig.",
  });
});
