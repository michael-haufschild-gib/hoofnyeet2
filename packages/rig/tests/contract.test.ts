import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageContractProblems } from '../../testkit/src/index.ts';
import * as entry from '../src/index.ts';

void test('@kiln/rig leans on core alone, compiles without any DOM type and exports exactly its rig, pose, track, sample, IK, skin, socket, lookup and dump functions', () => {
  const problems = packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    [
      'advance',
      'attachmentAt',
      'channelAt',
      'compileRig',
      'composeSkin',
      'createPose',
      'dumpPose',
      'IDENTITY_AFFINE',
      'LOCAL_OFFSET',
      'parseRigDef',
      'playClip',
      'POSE_STRIDE',
      'sample',
      'setupPose',
      'skinAttachment',
      'slotAt',
      'solveIk',
      'solveSocket',
      'solveWorld',
      'WORLD_OFFSET',
    ],
  );
  assert.deepEqual(problems, []);
});
