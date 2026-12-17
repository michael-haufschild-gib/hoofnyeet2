/**
 * A small leg rig that uses every part of a RigDef: each inherit mode, every
 * attachment type, every timeline kind and curve, events, an IK pair, a
 * socket and a hull body. Tests derive broken variants from it.
 */

import type { RigDef } from '../../src/index.ts';

/** The frames MINI's skins draw. */
export const MINI_FRAMES: ReadonlySet<string> = new Set([
  'legs/thigh',
  'legs/whole',
  'legs/thigh-bruised',
]);

/** The rig every validator test starts from; it compiles without error. */
export const MINI: RigDef = {
  id: 'mini',
  bones: [
    { name: 'root', parent: null, x: 0, y: 0, rotation: 0, length: 0 },
    {
      name: 'hip',
      parent: 'root',
      x: 0,
      y: -10,
      rotation: 1.5,
      scaleX: 1.2,
      length: 20,
    },
    {
      name: 'knee',
      parent: 'hip',
      x: 20,
      y: 0,
      rotation: 0.25,
      shearX: 0.1,
      length: 20,
    },
    {
      name: 'foot',
      parent: 'root',
      x: 0,
      y: 30,
      rotation: 0,
      length: 0,
      inherit: 'noRotation',
    },
    {
      name: 'spur',
      parent: 'knee',
      x: 20,
      y: 0,
      rotation: 0,
      scaleY: 0.5,
      length: 4,
      inherit: 'noScale',
    },
  ],
  slots: [
    { name: 'leg', bone: 'hip', attachment: 'thigh' },
    {
      name: 'shin',
      bone: 'knee',
      attachment: null,
      rgba: 0xff0000ff,
      blend: 'add',
    },
    { name: 'mark', bone: 'spur', attachment: 'tip' },
  ],
  skins: {
    default: {
      leg: {
        thigh: {
          type: 'region',
          frame: 'legs/thigh',
          x: 10,
          y: 0,
          rotation: 0,
          w: 20,
          h: 8,
          pivot: [0.5, 0.5],
        },
        outline: { type: 'hull', points: [0, -4, 20, -4, 20, 4, 0, 4] },
      },
      shin: {
        shin: {
          type: 'sliced',
          frame: 'legs/whole',
          from: [10, 40],
          to: [10, 80],
          w: 12,
        },
      },
      mark: { tip: { type: 'point', x: 4, y: 0, rotation: 0 } },
    },
    bruised: {
      leg: {
        thigh: {
          type: 'region',
          frame: 'legs/thigh-bruised',
          x: 10,
          y: 0,
          rotation: 0,
          w: 20,
          h: 8,
          pivot: [0.5, 0.5],
        },
      },
    },
  },
  clips: {
    kick: {
      duration: 1,
      timelines: [
        {
          kind: 'rotate',
          bone: 'hip',
          keys: [
            { t: 0, v: 0, curve: [0.25, 0, 0.75, 1] },
            { t: 0.5, v: 1.2 },
            { t: 1, v: 0 },
          ],
        },
        {
          kind: 'x',
          bone: 'knee',
          keys: [
            { t: 0, v: 0, curve: 'stepped' },
            { t: 1, v: 2 },
          ],
        },
        { kind: 'y', bone: 'knee', keys: [{ t: 0, v: 0, curve: 'linear' }] },
        {
          kind: 'scaleX',
          bone: 'hip',
          keys: [
            { t: 0, v: 1 },
            { t: 0.5, v: 1.1 },
          ],
        },
        { kind: 'scaleY', bone: 'hip', keys: [{ t: 0, v: 1 }] },
        { kind: 'shearX', bone: 'knee', keys: [{ t: 0.2, v: 0.05 }] },
        {
          kind: 'rgba',
          slot: 'shin',
          keys: [
            { t: 0, v: 0xffffffff },
            { t: 1, v: 0xff000080 },
          ],
        },
        {
          kind: 'attachment',
          slot: 'shin',
          keys: [
            { t: 0, v: 'shin' },
            { t: 0.9, v: null },
          ],
        },
        {
          kind: 'drawOrder',
          keys: [
            { t: 0, v: ['shin', 'leg', 'mark'] },
            { t: 1, v: null },
          ],
        },
      ],
      events: [
        { t: 0.25, name: 'lift' },
        { t: 0.5, name: 'hit' },
      ],
    },
    idle: { duration: 0, timelines: [] },
  },
  ik: [
    { name: 'reach', bones: ['hip', 'knee'], target: 'foot', bend: 1, mix: 1 },
  ],
  sockets: { heel: { bone: 'knee', x: 20, y: 2, rotation: 0.5 } },
  physics: {
    hip: { shape: 'hull', hull: 'outline', limits: [-1, 1], density: 1 },
    knee: { shape: 'capsule' },
  },
};
