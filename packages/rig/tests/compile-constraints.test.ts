import assert from 'node:assert/strict';
import test from 'node:test';
import type { RigDef } from '../src/index.ts';
import { type Draft, errorsByCase, present, variant } from './support/draft.ts';

const reach = (d: Draft<RigDef>) => present(d.ik?.[0], 'reach constraint');

void test('compileRig reports every IK, socket and physics problem with its path and the fix: repeated names, unknown bones, broken pairs, bones IK cannot turn, targets in the chain or above it, mixes, hulls, limits and densities', () => {
  const cases = {
    'an IK name used twice with unknown bones': variant((d) => {
      d.ik = [
        reach(d),
        { name: 'reach', bones: ['hipp'], target: 'fot', bend: -1, mix: 0.5 },
      ];
    }),
    'an IK pair that is not parent and child': variant((d) => {
      reach(d).bones = ['hip', 'spur'];
    }),
    'an IK on a bone that inherits noRotation': variant((d) => {
      reach(d).bones = ['foot'];
      reach(d).target = 'knee';
    }),
    'an IK pair ending at the root': variant((d) => {
      reach(d).bones = ['hip', 'root'];
    }),
    'an IK target that hangs from the chain': variant((d) => {
      reach(d).target = 'spur';
    }),
    'an IK target in the chain': variant((d) => {
      reach(d).target = 'knee';
    }),
    'an IK target the chain hangs from': variant((d) => {
      reach(d).target = 'root';
    }),
    'an IK mix above 1': variant((d) => {
      reach(d).mix = 1.5;
    }),
    'an IK mix that is not finite': variant((d) => {
      reach(d).mix = Number.NaN;
    }),
    'a socket on a bone name with a typo': variant((d) => {
      d.sockets = {
        heel: {
          bone: 'kne',
          x: Number.NaN,
          y: 0,
          rotation: Number.POSITIVE_INFINITY,
        },
      };
    }),
    'physics bodies on unknown bones and with wrong hulls': variant((d) => {
      d.physics = {
        hips: { shape: 'box' },
        knee: { shape: 'box', hull: 'outline' },
        hip: { shape: 'hull' },
        foot: { shape: 'hull', hull: 'outline' },
      };
    }),
    'physics limits and densities out of range': variant((d) => {
      d.physics = {
        hip: { shape: 'capsule', limits: [1, -1], density: 0 },
        knee: { shape: 'box', limits: [Number.NaN, 1], density: Number.NaN },
      };
    }),
  };
  assert.deepEqual(errorsByCase(cases), {
    'an IK name used twice with unknown bones': [
      {
        code: 'duplicate',
        path: 'ik[1].name',
        message:
          "ik[1] repeats the IK constraint name 'reach' of ik[0]: rename one of them, since everything refers to IK constraints by name.",
      },
      {
        code: 'unknown-ref',
        path: 'ik[1].bones[0]',
        message:
          "ik[1] 'reach' bends bone 'hipp', which is not a bone: did you mean 'hip'?",
      },
      {
        code: 'unknown-ref',
        path: 'ik[1].target',
        message:
          "ik[1] 'reach' aims at bone 'fot', which is not a bone: did you mean 'foot'?",
      },
    ],
    'an IK pair that is not parent and child': [
      {
        code: 'invalid',
        path: 'ik[0].bones',
        message:
          "ik[0] 'reach' bends 'hip' and 'spur', but 'spur' hangs from 'knee': list a bone and its direct child, as ['knee', 'spur'].",
      },
      {
        code: 'invalid',
        path: 'ik[0].bones[1]',
        message:
          "ik[0] 'reach' bends 'spur', which inherits 'noScale': IK turns only bones that take their parent's whole transform, so give 'spur' inherit 'normal' (or leave inherit out), or bend another bone.",
      },
    ],
    'an IK on a bone that inherits noRotation': [
      {
        code: 'invalid',
        path: 'ik[0].bones[0]',
        message:
          "ik[0] 'reach' bends 'foot', which inherits 'noRotation': IK turns only bones that take their parent's whole transform, so give 'foot' inherit 'normal' (or leave inherit out), or bend another bone.",
      },
    ],
    'an IK pair ending at the root': [
      {
        code: 'invalid',
        path: 'ik[0].bones',
        message:
          "ik[0] 'reach' bends 'hip' and 'root', but 'root' is the root, so it hangs from no bone: list a bone and its direct child.",
      },
      {
        code: 'cycle',
        path: 'ik[0].target',
        message:
          "ik[0] 'reach' aims at 'foot', which moves with 'root' that the constraint turns, so every solve would chase its own target: aim at a bone that does not hang from the chain.",
      },
    ],
    'an IK target that hangs from the chain': [
      {
        code: 'cycle',
        path: 'ik[0].target',
        message:
          "ik[0] 'reach' aims at 'spur', which moves with 'hip' that the constraint turns, so every solve would chase its own target: aim at a bone that does not hang from the chain.",
      },
    ],
    'an IK target in the chain': [
      {
        code: 'cycle',
        path: 'ik[0].target',
        message:
          "ik[0] 'reach' aims at 'knee', which moves with 'hip' that the constraint turns, so every solve would chase its own target: aim at a bone that does not hang from the chain.",
      },
    ],
    'an IK target the chain hangs from': [
      {
        code: 'cycle',
        path: 'ik[0].target',
        message:
          "ik[0] 'reach' aims at 'root', which 'hip' hangs from: solveIk moves the target bone onto the target, which would drag the chain along and leave the tip short, so aim at a bone the chain does not hang from, such as a child of the root beside the chain.",
      },
    ],
    'an IK mix above 1': [
      {
        code: 'invalid',
        path: 'ik[0].mix',
        message:
          'ik[0].mix is 1.5: write a fraction from 0 (pose only) to 1 (solve only).',
      },
    ],
    'an IK mix that is not finite': [
      {
        code: 'invalid',
        path: 'ik[0].mix',
        message: 'ik[0].mix is NaN: write a finite fraction from 0 to 1.',
      },
    ],
    'a socket on a bone name with a typo': [
      {
        code: 'unknown-ref',
        path: 'sockets.heel.bone',
        message:
          "sockets.heel hangs from bone 'kne', which is not a bone: did you mean 'knee'?",
      },
      {
        code: 'invalid',
        path: 'sockets.heel.x',
        message: 'sockets.heel.x is NaN: write a finite number of px.',
      },
      {
        code: 'invalid',
        path: 'sockets.heel.rotation',
        message:
          'sockets.heel.rotation is Infinity: write a finite number of radians.',
      },
    ],
    'physics bodies on unknown bones and with wrong hulls': [
      {
        code: 'unknown-ref',
        path: 'physics.hips',
        message:
          "physics.hips gives a body to 'hips', which is not a bone: did you mean 'hip'?",
      },
      {
        code: 'invalid',
        path: 'physics.knee.hull',
        message:
          "physics.knee.hull is set but shape is 'box': set shape to 'hull', or delete hull.",
      },
      {
        code: 'invalid',
        path: 'physics.hip.hull',
        message:
          "physics.hip has shape 'hull' but no hull: name a hull attachment of a slot on 'hip', or pick shape 'box' or 'capsule'.",
      },
      {
        code: 'unknown-ref',
        path: 'physics.foot.hull',
        message:
          "physics.foot.hull names 'outline', which no skin holds as a hull attachment on a slot of 'foot': add { type: 'hull', points } under such a slot, or fix the name.",
      },
    ],
    'physics limits and densities out of range': [
      {
        code: 'invalid',
        path: 'physics.hip.limits',
        message:
          'physics.hip.limits is [1, -1]: write [min, max] radians with min at most max.',
      },
      {
        code: 'invalid',
        path: 'physics.hip.density',
        message:
          "physics.hip.density is 0: write a density above 0, relative to the rig's other bodies.",
      },
      {
        code: 'invalid',
        path: 'physics.knee.limits[0]',
        message:
          'physics.knee.limits[0] is NaN: write a finite number of radians.',
      },
      {
        code: 'invalid',
        path: 'physics.knee.density',
        message: 'physics.knee.density is NaN: write a finite density above 0.',
      },
    ],
  });
});
