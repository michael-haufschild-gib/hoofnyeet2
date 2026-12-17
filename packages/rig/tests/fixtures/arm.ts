/**
 * A two-bone arm with clips of constant keys, so crossfades, alphas and
 * additive layers have values a test can work out by hand, plus a looping
 * clip and a one-shot clip with events for advance.
 */

import {
  compileRig,
  LOCAL_OFFSET,
  type Pose,
  POSE_STRIDE,
  type Rig,
  type RigDef,
} from '../../src/index.ts';

const POINT = { type: 'point', x: 0, y: 0, rotation: 0 } as const;

/**
 * The arm. Setup: arm turned 0.5 rad and stretched to scaleX 2, hand at
 * its tip; slots arm (bare, white), hand (fist) and glow (hidden).
 */
export const ARM: RigDef = {
  id: 'arm',
  bones: [
    { name: 'root', parent: null, x: 0, y: 0, rotation: 0, length: 0 },
    {
      name: 'arm',
      parent: 'root',
      x: 0,
      y: 0,
      rotation: 0.5,
      scaleX: 2,
      length: 10,
    },
    { name: 'hand', parent: 'arm', x: 10, y: 0, rotation: 0, length: 4 },
  ],
  slots: [
    { name: 'arm', bone: 'arm', attachment: 'bare' },
    { name: 'hand', bone: 'hand', attachment: 'fist' },
    { name: 'glow', bone: 'hand', attachment: null, rgba: 0x00000000 },
  ],
  skins: {
    default: {
      arm: { bare: POINT, sleeve: POINT },
      hand: { fist: POINT, palm: POINT },
      glow: { spark: POINT },
    },
  },
  clips: {
    lift: {
      duration: 1,
      timelines: [
        { kind: 'rotate', bone: 'arm', keys: [{ t: 0, v: 1 }] },
        { kind: 'x', bone: 'arm', keys: [{ t: 0, v: 4 }] },
        { kind: 'rgba', slot: 'arm', keys: [{ t: 0, v: 0x000000ff }] },
        { kind: 'attachment', slot: 'arm', keys: [{ t: 0, v: 'sleeve' }] },
        { kind: 'drawOrder', keys: [{ t: 0, v: ['hand', 'arm', 'glow'] }] },
      ],
    },
    drop: {
      duration: 1,
      timelines: [
        { kind: 'rotate', bone: 'arm', keys: [{ t: 0, v: 3 }] },
        { kind: 'y', bone: 'hand', keys: [{ t: 0, v: 2 }] },
        { kind: 'attachment', slot: 'hand', keys: [{ t: 0, v: 'palm' }] },
      ],
    },
    nod: {
      duration: 1,
      timelines: [
        { kind: 'rotate', bone: 'arm', keys: [{ t: 0, v: 0.5 }] },
        { kind: 'scaleX', bone: 'arm', keys: [{ t: 0, v: 1.5 }] },
      ],
    },
    beat: {
      duration: 0.5,
      timelines: [
        {
          kind: 'rotate',
          bone: 'hand',
          keys: [
            { t: 0, v: 0 },
            { t: 0.5, v: 1 },
          ],
        },
      ],
      events: [
        { t: 0, name: 'down' },
        { t: 0.25, name: 'up' },
        { t: 0.5, name: 'end' },
      ],
    },
    once: {
      duration: 0.4,
      timelines: [
        {
          kind: 'x',
          bone: 'hand',
          keys: [
            { t: 0, v: 0 },
            { t: 0.4, v: 8 },
          ],
        },
      ],
      events: [
        { t: 0.1, name: 'a' },
        { t: 0.4, name: 'b' },
      ],
    },
  },
};

/** `def` compiled, or a thrown error listing what compileRig reported. */
export function compiled(def: RigDef): Rig {
  const result = compileRig(def);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

/** Bone `bone`'s channel `key` in pose `p`. */
export function channel(
  r: Rig,
  p: Pose,
  bone: string,
  key: keyof typeof LOCAL_OFFSET,
): number {
  const index = r.boneIndex.get(bone);
  if (index === undefined) throw new Error(`rig ${r.id} has no bone ${bone}`);
  return p.local[index * POSE_STRIDE + LOCAL_OFFSET[key]] ?? Number.NaN;
}

/** The attachment names pose `p` shows per slot, 'none' for hidden ones. */
export function shown(r: Rig, p: Pose): string[] {
  return [...p.attachment].map((i) => r.attachments[i] ?? 'none');
}

/** `value` rounded to 9 decimals (-0 as 0), so float noise does not fail a comparison. */
export function near(value: number): number {
  return Math.round(value * 1e9) / 1e9 || 0;
}
