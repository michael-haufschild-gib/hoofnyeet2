import assert from 'node:assert/strict';
import test from 'node:test';
import { compileRig, type RigDef } from '../src/index.ts';
import { MINI } from './fixtures/mini.ts';
import { errorsByCase, present, variant } from './support/draft.ts';

/** MINI with two frames misspelled, which only an atlas check notices. */
const MISSING_FRAMES: RigDef = variant((d) => {
  const thigh = present(d.skins.bruised?.leg?.thigh, 'bruised thigh');
  const shin = present(d.skins.default?.shin?.shin, 'shin');
  if (thigh.type !== 'region' || shin.type !== 'sliced')
    throw new Error('the leg images changed');
  thigh.frame = 'legs/thigh-bruisd';
  shin.frame = 'legs/hole';
});

void test('compileRig checks frames only against an atlas it is given, so MINI with misspelled frames compiles without one', () => {
  const compiled = compileRig(MISSING_FRAMES);
  assert.deepEqual(compiled.ok ? compiled.value.frames : compiled.error, [
    'legs/thigh',
    'legs/hole',
    'legs/thigh-bruisd',
  ]);
});

void test('compileRig reports every slot and skin problem with its path and the fix: repeated or unknown names, tints, sizes, pivots, strips, hulls, frames the atlas lacks and table limits', () => {
  const cases = {
    'a slot name used twice': variant((d) => {
      present(d.slots[2], 'mark').name = 'leg';
    }),
    'a slot on a bone name with a typo': variant((d) => {
      present(d.slots[0], 'leg').bone = 'hips';
    }),
    'tints that are not 0xRRGGBBAA': variant((d) => {
      present(d.slots[0], 'leg').rgba = 0.5;
      present(d.slots[1], 'shin').rgba = 0x1ffffffff;
    }),
    'more slots than a pose can order': {
      ...MINI,
      slots: Array.from({ length: 257 }, (_, i) => ({
        name: `s${i}`,
        bone: 'root',
        attachment: null,
      })),
      skins: {},
      clips: {},
      physics: {},
    },
    'a setup attachment no skin holds': variant((d) => {
      present(d.slots[0], 'leg').attachment = 'thigk';
    }),
    'a skin entry for a slot name with a typo': variant((d) => {
      d.skins.bruised = { legs: present(d.skins.bruised?.leg, 'bruised leg') };
    }),
    'region sizes, pivot and rotation out of range': variant((d) => {
      const thigh = present(d.skins.default?.leg?.thigh, 'thigh');
      if (thigh.type !== 'region') throw new Error('the thigh is a region');
      thigh.w = 0;
      thigh.h = -1;
      thigh.pivot[1] = Number.NaN;
      thigh.rotation = Number.NaN;
    }),
    'a sliced strip of no length': variant((d) => {
      const shin = present(d.skins.default?.shin?.shin, 'shin');
      if (shin.type !== 'sliced') throw new Error('the shin is sliced');
      shin.to = [10, 40];
      shin.w = Number.NaN;
    }),
    'a sliced end that is not finite': variant((d) => {
      const shin = present(d.skins.default?.shin?.shin, 'shin');
      if (shin.type !== 'sliced') throw new Error('the shin is sliced');
      shin.to[1] = Number.NaN;
    }),
    'a hull of five numbers': variant((d) => {
      const outline = present(d.skins.default?.leg?.outline, 'outline');
      if (outline.type !== 'hull') throw new Error('the outline is a hull');
      outline.points = [0, 0, 1, 1, Number.NaN];
    }),
    'a point that is not finite': variant((d) => {
      const tip = present(d.skins.default?.mark?.tip, 'tip');
      if (tip.type !== 'point') throw new Error('the tip is a point');
      tip.x = Number.NaN;
    }),
    'frames the atlas lacks': MISSING_FRAMES,
    'more attachment names than a pose can index': variant((d) => {
      d.skins.extra = {
        mark: Object.fromEntries(
          Array.from({ length: 32768 }, (_, i) => [
            `p${i}`,
            { type: 'point', x: 0, y: 0, rotation: 0 },
          ]),
        ),
      };
    }),
  };
  assert.deepEqual(errorsByCase(cases), {
    'a slot name used twice': [
      {
        code: 'duplicate',
        path: 'slots[2].name',
        message:
          "slots[2] repeats the slot name 'leg' of slots[0]: rename one of them, since everything refers to slots by name.",
      },
      {
        code: 'unknown-ref',
        path: 'skins.default.mark',
        message:
          "skins.default.mark holds attachments for slot 'mark', which is not a slot: use one of 'leg', 'shin'.",
      },
      {
        code: 'unknown-ref',
        path: 'slots[2].attachment',
        message:
          "slots[2] 'leg' starts with attachment 'tip', which no skin holds for slot 'leg': use one of 'thigh', 'outline'. Add it under the slot in a skin, or set attachment to null.",
      },
      {
        code: 'unknown-ref',
        path: 'clips.kick.timelines[8].keys[0].v[2]',
        message:
          "clips.kick.timelines[8].keys[0].v[2] names 'mark', which is not a slot: use one of 'leg', 'shin'.",
      },
    ],
    'a slot on a bone name with a typo': [
      {
        code: 'unknown-ref',
        path: 'slots[0].bone',
        message:
          "slots[0] 'leg' sits on bone 'hips', which is not a bone: did you mean 'hip'?",
      },
      {
        code: 'unknown-ref',
        path: 'physics.hip.hull',
        message:
          "physics.hip.hull names 'outline', which no skin holds as a hull attachment on a slot of 'hip': add { type: 'hull', points } under such a slot, or fix the name.",
      },
    ],
    'tints that are not 0xRRGGBBAA': [
      {
        code: 'invalid',
        path: 'slots[0].rgba',
        message:
          'slots[0].rgba is 0.5: write a whole number from 0 to 0xffffffff, as 0xRRGGBBAA (0xffffffff draws the image as it is).',
      },
      {
        code: 'invalid',
        path: 'slots[1].rgba',
        message:
          'slots[1].rgba is 8589934591: write a whole number from 0 to 0xffffffff, as 0xRRGGBBAA (0xffffffff draws the image as it is).',
      },
    ],
    'more slots than a pose can order': [
      {
        code: 'invalid',
        path: 'slots',
        message:
          'slots holds 257 slots, more than the 256 a pose can order: merge slots that never overlap, or split the rig in two.',
      },
    ],
    'a setup attachment no skin holds': [
      {
        code: 'unknown-ref',
        path: 'slots[0].attachment',
        message:
          "slots[0] 'leg' starts with attachment 'thigk', which no skin holds for slot 'leg': did you mean 'thigh'? Add it under the slot in a skin, or set attachment to null.",
      },
    ],
    'a skin entry for a slot name with a typo': [
      {
        code: 'unknown-ref',
        path: 'skins.bruised.legs',
        message:
          "skins.bruised.legs holds attachments for slot 'legs', which is not a slot: did you mean 'leg'?",
      },
    ],
    'region sizes, pivot and rotation out of range': [
      {
        code: 'invalid',
        path: 'skins.default.leg.thigh.rotation',
        message:
          'skins.default.leg.thigh.rotation is NaN: write a finite number of radians.',
      },
      {
        code: 'invalid',
        path: 'skins.default.leg.thigh.w',
        message:
          'skins.default.leg.thigh.w is 0: a size is above 0 px; to hide a slot, set its attachment to null.',
      },
      {
        code: 'invalid',
        path: 'skins.default.leg.thigh.h',
        message:
          'skins.default.leg.thigh.h is -1: a size is above 0 px; to hide a slot, set its attachment to null.',
      },
      {
        code: 'invalid',
        path: 'skins.default.leg.thigh.pivot[1]',
        message:
          'skins.default.leg.thigh.pivot[1] is NaN: write a finite fraction of h.',
      },
    ],
    'a sliced strip of no length': [
      {
        code: 'invalid',
        path: 'skins.default.shin.shin.w',
        message:
          'skins.default.shin.shin.w is NaN: write a size in px above 0.',
      },
      {
        code: 'invalid',
        path: 'skins.default.shin.shin.to',
        message:
          'skins.default.shin.shin.from and skins.default.shin.shin.to are the same point, so the strip has no length: set them to the two ends of the limb in the frame.',
      },
    ],
    'a sliced end that is not finite': [
      {
        code: 'invalid',
        path: 'skins.default.shin.shin.to[1]',
        message:
          'skins.default.shin.shin.to[1] is NaN: write a finite number of px in the frame.',
      },
    ],
    'a hull of five numbers': [
      {
        code: 'invalid',
        path: 'skins.default.leg.outline.points[4]',
        message:
          'skins.default.leg.outline.points[4] is NaN: write a finite number of px.',
      },
      {
        code: 'invalid',
        path: 'skins.default.leg.outline.points',
        message:
          'skins.default.leg.outline.points holds 5 numbers: write x, y pairs for at least 3 corners (6 numbers or more, an even count).',
      },
    ],
    'a point that is not finite': [
      {
        code: 'invalid',
        path: 'skins.default.mark.tip.x',
        message:
          'skins.default.mark.tip.x is NaN: write a finite number of px.',
      },
    ],
    'frames the atlas lacks': [
      {
        code: 'missing-frame',
        path: 'skins.default.shin.shin.frame',
        message:
          "skins.default.shin.shin.frame 'legs/hole' is not in the atlas: did you mean 'legs/whole'? Add the image to the atlas or fix the frame name.",
      },
      {
        code: 'missing-frame',
        path: 'skins.bruised.leg.thigh.frame',
        message:
          "skins.bruised.leg.thigh.frame 'legs/thigh-bruisd' is not in the atlas: did you mean 'legs/thigh-bruised'? Add the image to the atlas or fix the frame name.",
      },
    ],
    'more attachment names than a pose can index': [
      {
        code: 'invalid',
        path: 'skins',
        message:
          'the skins hold 32772 attachment names, more than the 32767 a pose can index: reuse names across skins, since a skin picks the image per slot.',
      },
    ],
  });
});
