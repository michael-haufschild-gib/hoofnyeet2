import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { packageContractProblems } from '../../testkit/src/index.ts';
import * as entry from '../src/index.ts';

void test('@kiln/render may use core, assets and pixi.js, with DOM types, and exports the host, scopes, passes, camera, particles, labels, acts and atlas API', () => {
  const problems = packageContractProblems(
    readFileSync,
    import.meta.dirname,
    entry,
    [
      'Acts',
      'Atlas',
      'bitmapTexture',
      'CAMERA_FEEL',
      'Camera2D',
      'createRenderHost',
      'definePass',
      'FADE_SHARE',
      'FONT_WAIT_FRAMES',
      'gridFrames',
      'LABEL_FEEL',
      'LabelFont',
      'Labels',
      'MAX_BATCH_TEXTURES',
      'MESH_VERTEX',
      'ParallaxBackdrop',
      'ParticleField',
      'PASS_GLSL',
      'PASS_VERTEX',
      'rebuildGroups',
      'reclaimLargeTargets',
      'RESTORE_POLICY',
      'TIER_PARTICLES',
      'unitQuad',
      'unownedPass',
      'UPLOAD_POLICY',
      'warmMesh',
    ],
  );
  assert.deepEqual(problems, []);
});

void test('the render policies hold the numbers of design §3.4: 3 s to restore, 2 failures a minute, 4 MB a frame, 8 batch textures, particles halved at tier 3', () => {
  assert.deepEqual(entry.RESTORE_POLICY, {
    deadlineS: 3,
    failures: 2,
    windowS: 60,
  });
  assert.equal(entry.UPLOAD_POLICY.frameBytes, 4 * 1024 * 1024);
  assert.equal(entry.MAX_BATCH_TEXTURES, 8);
  assert.deepEqual(entry.TIER_PARTICLES, { 0: 1, 1: 1, 2: 1, 3: 0.5 });
});

void test("the camera, labels and particles keep Fury's feel: trauma 1.9/s, kick 0.12 at most, 22 units of shake, labels rising 70 px/s, 14 up at once", () => {
  assert.deepEqual(
    [
      entry.CAMERA_FEEL.traumaDecay,
      entry.CAMERA_FEEL.punchDecay,
      entry.CAMERA_FEEL.punchMax,
      entry.CAMERA_FEEL.shake,
    ],
    [1.9, 9, 0.12, 22],
  );
  assert.deepEqual([entry.LABEL_FEEL.rise, entry.LABEL_FEEL.most], [-70, 14]);
  assert.equal(entry.FADE_SHARE, 0.3);
});
