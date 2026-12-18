/**
 * The doll: a four-legged cut-out for ragdoll tests. Its torso is a box,
 * its head a hull, its foreleg a capsule and its hindleg a box, each leg
 * and the head jointed to the torso within limits; its hoof rides the
 * hindleg and its tail hangs from the bodiless root. Its gallop clip slides
 * the root at 60 px/s, tips the torso at 0.2 rad/s and swings the foreleg
 * on an ease, so its speed changes from tick to tick.
 */

import { compileRig, type Rig, type RigDef } from '../../../rig/src/index.ts';

/** A region of a 10 px square frame on a bone's axis. */
function square(x: number) {
  return {
    type: 'region',
    frame: 'blot',
    x,
    y: 0,
    rotation: 0,
    w: 10,
    h: 10,
    pivot: [0.5, 0.5],
  } as const;
}

/** The doll. */
export const DOLL: RigDef = {
  id: 'doll',
  bones: [
    { name: 'root', parent: null, x: 0, y: 0, rotation: 0, length: 0 },
    { name: 'torso', parent: 'root', x: -20, y: -50, rotation: 0, length: 40 },
    { name: 'head', parent: 'torso', x: 40, y: 0, rotation: -0.6, length: 18 },
    {
      name: 'foreleg',
      parent: 'torso',
      x: 34,
      y: 6,
      rotation: 1.5,
      length: 30,
    },
    { name: 'hindleg', parent: 'torso', x: 4, y: 6, rotation: 1.6, length: 30 },
    { name: 'hoof', parent: 'hindleg', x: 30, y: 0, rotation: 0, length: 6 },
    { name: 'tail', parent: 'root', x: -24, y: -52, rotation: 2.6, length: 14 },
  ],
  slots: [
    { name: 'torso', bone: 'torso', attachment: 'coat' },
    { name: 'head', bone: 'head', attachment: 'face' },
    { name: 'foreleg', bone: 'foreleg', attachment: 'shin' },
    { name: 'hindleg', bone: 'hindleg', attachment: 'shin' },
    { name: 'hoof', bone: 'hoof', attachment: 'shin' },
    { name: 'tail', bone: 'tail', attachment: 'shin' },
  ],
  skins: {
    default: {
      torso: { coat: square(20) },
      head: {
        face: square(9),
        skull: {
          type: 'hull',
          points: [0, -8, 18, -6, 20, 4, 6, 10, -2, 2, 8, 0],
        },
      },
      foreleg: { shin: square(15) },
      hindleg: { shin: square(15) },
      hoof: { shin: square(3) },
      tail: { shin: square(7) },
    },
  },
  clips: {
    gallop: {
      duration: 1,
      timelines: [
        {
          kind: 'x',
          bone: 'root',
          keys: [
            { t: 0, v: 0 },
            { t: 1, v: 60 },
          ],
        },
        {
          kind: 'rotate',
          bone: 'torso',
          keys: [
            { t: 0, v: 0 },
            { t: 1, v: 0.2 },
          ],
        },
        {
          kind: 'rotate',
          bone: 'foreleg',
          keys: [
            { t: 0, v: 0, curve: [0.4, 0, 0.6, 1] },
            { t: 1, v: 0.9 },
          ],
        },
      ],
    },
  },
  physics: {
    torso: { shape: 'box', density: 2 },
    head: { shape: 'hull', hull: 'skull', limits: [-1, 0] },
    foreleg: { shape: 'capsule', limits: [0.6, 2.2] },
    hindleg: { shape: 'box', limits: [0.8, 2.3] },
  },
};

/** `def` compiled; throws when it does not compile. */
export function compiled(def: RigDef = DOLL): Rig {
  const made = compileRig(def);
  if (!made.ok) throw new Error(made.error.map((e) => e.message).join('\n'));
  return made.value;
}
