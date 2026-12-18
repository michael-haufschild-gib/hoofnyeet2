/**
 * The puppet: a small rig with every attachment type RigView draws or
 * skips (regions, a sliced leg, a point, a hull), a hidden additive slot,
 * two skins, clips that turn its arm, swap its face, tint its arm and
 * reorder its slots, and sockets on its head and hand.
 */

import { Rectangle, Texture, TextureSource } from 'pixi.js';
import { compileRig, type Rig, type RigDef } from '../../../rig/src/index.ts';

/** Every frame the puppet's skins draw, with its size in px. */
export const PUPPET_FRAMES: ReadonlyMap<string, readonly [number, number]> =
  new Map([
    ['legs', [16, 64]],
    ['body', [48, 32]],
    ['body-bruised', [48, 32]],
    ['arm', [32, 8]],
    ['face', [24, 24]],
    ['face-grin', [24, 24]],
    ['halo', [40, 40]],
  ]);

/** The puppet. Setup: torso upright over the root, head and arm on it, leg hanging from the root. */
export const PUPPET: RigDef = {
  id: 'puppet',
  bones: [
    { name: 'root', parent: null, x: 0, y: 0, rotation: 0, length: 0 },
    { name: 'torso', parent: 'root', x: 0, y: -40, rotation: -1.5, length: 40 },
    { name: 'head', parent: 'torso', x: 40, y: 0, rotation: 0.3, length: 20 },
    {
      name: 'arm',
      parent: 'torso',
      x: 30,
      y: 6,
      rotation: 2.4,
      scaleX: 1.1,
      length: 24,
    },
    {
      name: 'leg',
      parent: 'root',
      x: 0,
      y: -10,
      rotation: 1.4,
      shearX: 0.1,
      length: 30,
    },
  ],
  slots: [
    { name: 'leg', bone: 'leg', attachment: 'limb' },
    { name: 'torso', bone: 'torso', attachment: 'body' },
    { name: 'arm', bone: 'arm', attachment: 'arm', rgba: 0xffcc88ff },
    { name: 'head', bone: 'head', attachment: 'plain' },
    { name: 'glow', bone: 'head', attachment: null, blend: 'add' },
    { name: 'grip', bone: 'arm', attachment: 'hand' },
    { name: 'hitbox', bone: 'torso', attachment: 'box' },
  ],
  skins: {
    default: {
      leg: {
        limb: {
          type: 'sliced',
          frame: 'legs',
          from: [8, 4],
          to: [6, 60],
          w: 14,
        },
      },
      torso: {
        body: {
          type: 'region',
          frame: 'body',
          x: 20,
          y: 0,
          rotation: 1.5,
          w: 44,
          h: 24,
          pivot: [0.5, 0.5],
        },
      },
      arm: {
        arm: {
          type: 'region',
          frame: 'arm',
          x: 0,
          y: 0,
          rotation: 0,
          w: 26,
          h: 7,
          pivot: [0, 0.5],
        },
      },
      head: {
        plain: {
          type: 'region',
          frame: 'face',
          x: 10,
          y: 0,
          rotation: 0.2,
          w: 22,
          h: 22,
          pivot: [0.5, 0.6],
        },
        grin: {
          type: 'region',
          frame: 'face-grin',
          x: 10,
          y: 0,
          rotation: 0.2,
          w: 22,
          h: 22,
          pivot: [0.5, 0.6],
        },
      },
      glow: {
        halo: {
          type: 'region',
          frame: 'halo',
          x: 10,
          y: 0,
          rotation: 0,
          w: 40,
          h: 40,
          pivot: [0.5, 0.5],
        },
      },
      grip: { hand: { type: 'point', x: 24, y: 0, rotation: 0 } },
      hitbox: {
        box: { type: 'hull', points: [0, -12, 40, -12, 40, 12, 0, 12] },
      },
    },
    bruised: {
      torso: {
        body: {
          type: 'region',
          frame: 'body-bruised',
          x: 20,
          y: 0,
          rotation: 1.5,
          w: 44,
          h: 24,
          pivot: [0.5, 0.5],
        },
      },
    },
  },
  clips: {
    wave: {
      duration: 1,
      timelines: [
        {
          kind: 'rotate',
          bone: 'arm',
          keys: [
            { t: 0, v: 0 },
            { t: 0.5, v: -1.1 },
            { t: 1, v: 0 },
          ],
        },
        {
          kind: 'rotate',
          bone: 'torso',
          keys: [
            { t: 0, v: 0, curve: [0.3, 0, 0.7, 1] },
            { t: 0.5, v: 0.2 },
            { t: 1, v: 0 },
          ],
        },
        {
          kind: 'rgba',
          slot: 'arm',
          keys: [
            { t: 0, v: 0xffcc88ff },
            { t: 1, v: 0xff2020c0 },
          ],
        },
      ],
    },
    grin: {
      duration: 1,
      timelines: [
        {
          kind: 'attachment',
          slot: 'head',
          keys: [
            { t: 0, v: 'plain' },
            { t: 0.5, v: 'grin' },
          ],
        },
        {
          kind: 'attachment',
          slot: 'glow',
          keys: [{ t: 0.5, v: 'halo' }],
        },
      ],
    },
    duck: {
      duration: 1,
      timelines: [
        {
          kind: 'drawOrder',
          keys: [
            { t: 0, v: null },
            {
              t: 0.5,
              v: ['leg', 'head', 'glow', 'torso', 'arm', 'grip', 'hitbox'],
            },
          ],
        },
      ],
    },
  },
  sockets: {
    hat: { bone: 'head', x: 20, y: -4, rotation: 0.2 },
    hand: { bone: 'arm', x: 24, y: 0, rotation: -0.4 },
  },
};

/** The puppet compiled against its frames; throws when it does not compile. */
export function puppet(): Rig {
  const compiled = compileRig(PUPPET, new Set(PUPPET_FRAMES.keys()));
  if (!compiled.ok)
    throw new Error(compiled.error.map((e) => e.message).join('\n'));
  return compiled.value;
}

/**
 * Art for the puppet: one texture per frame on a source of its own, at the
 * frame's size, made on first ask and kept.
 */
export function puppetArt(): (frame: string) => Texture {
  const made = new Map<string, Texture>();
  return (frame) => {
    const known = made.get(frame);
    if (known !== undefined) return known;
    const [width, height] = PUPPET_FRAMES.get(frame) ?? [1, 1];
    const texture = new Texture({
      source: new TextureSource({ width, height, label: frame }),
      frame: new Rectangle(0, 0, width, height),
      label: frame,
    });
    made.set(frame, texture);
    return texture;
  };
}
