import assert from 'node:assert/strict';
import test from 'node:test';
import { compileRig } from '../src/index.ts';
import { MINI, MINI_FRAMES } from './fixtures/mini.ts';
import { errorsByCase, present, variant } from './support/draft.ts';

void test('compileRig flattens MINI into index tables: parents, inherit codes, setup channels, slot bones, attachments, tints, blends and frames', () => {
  const compiled = compileRig(MINI, MINI_FRAMES);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.error));
  const r = compiled.value;
  assert.deepEqual(
    {
      id: r.id,
      bones: r.bones,
      boneIndex: [...r.boneIndex],
      parent: [...r.parent],
      inherit: [...r.inherit],
      length: [...r.length],
      setup: [...r.setup],
      slots: r.slots,
      slotIndex: [...r.slotIndex],
      slotBone: [...r.slotBone],
      blend: r.blend,
      attachments: r.attachments,
      attachmentIndex: [...r.attachmentIndex],
      setupAttachment: [...r.setupAttachment],
      setupRgba: [...r.setupRgba],
      frames: r.frames,
    },
    {
      id: 'mini',
      bones: ['root', 'hip', 'knee', 'foot', 'spur'],
      boneIndex: [
        ['root', 0],
        ['hip', 1],
        ['knee', 2],
        ['foot', 3],
        ['spur', 4],
      ],
      parent: [-1, 0, 1, 0, 2],
      inherit: [0, 0, 0, 1, 2],
      length: [0, 20, 20, 0, 4],
      setup: [
        0, 0, 0, 1, 1, 0, 0, -10, 1.5, 1.2, 1, 0, 20, 0, 0.25, 1, 1, 0.1, 0, 30,
        0, 1, 1, 0, 20, 0, 0, 1, 0.5, 0,
      ],
      slots: ['leg', 'shin', 'mark'],
      slotIndex: [
        ['leg', 0],
        ['shin', 1],
        ['mark', 2],
      ],
      slotBone: [1, 2, 4],
      blend: ['normal', 'add', 'normal'],
      attachments: ['thigh', 'outline', 'shin', 'tip'],
      attachmentIndex: [
        ['thigh', 0],
        ['outline', 1],
        ['shin', 2],
        ['tip', 3],
      ],
      setupAttachment: [0, -1, 3],
      setupRgba: [0xffffffff, 0xff0000ff, 0xffffffff],
      frames: ['legs/thigh', 'legs/whole', 'legs/thigh-bruised'],
    },
  );
  assert.equal(r.def, MINI);
});

void test('compileRig reports every bone problem with its path and the fix: repeated names, bad setup values, a misplaced or second root, unknown parents, cycles and bones before their parents', () => {
  const cases = {
    'a bone name used twice': variant((d) => {
      present(d.bones[4], 'spur').name = 'knee';
    }),
    'no bones at all': {
      ...MINI,
      bones: [],
      slots: [],
      skins: {},
      clips: {},
      ik: [],
      sockets: {},
      physics: {},
    },
    'setup values out of range': variant((d) => {
      present(d.bones[1], 'hip').x = Number.NaN;
      present(d.bones[1], 'hip').scaleY = Number.POSITIVE_INFINITY;
      present(d.bones[2], 'knee').length = -3;
    }),
    'the root after another bone': variant((d) => {
      d.bones.splice(
        0,
        2,
        present(d.bones[1], 'hip'),
        present(d.bones[0], 'root'),
      );
    }),
    'a second bone without a parent': variant((d) => {
      present(d.bones[3], 'foot').parent = null;
    }),
    'no bone without a parent': variant((d) => {
      present(d.bones[0], 'root').parent = 'foot';
    }),
    'a parent name with a typo': variant((d) => {
      present(d.bones[2], 'knee').parent = 'hipp';
    }),
    'a parent cycle': variant((d) => {
      present(d.bones[1], 'hip').parent = 'spur';
    }),
    'a bone before its parent': variant((d) => {
      d.bones.splice(
        1,
        2,
        present(d.bones[2], 'knee'),
        present(d.bones[1], 'hip'),
      );
    }),
    'more bones than a rig can index': {
      ...MINI,
      bones: Array.from({ length: 32768 }, (_, i) => ({
        name: `b${i}`,
        parent: i === 0 ? null : 'b0',
        x: 0,
        y: 0,
        rotation: 0,
        length: 0,
      })),
      slots: [],
      skins: {},
      clips: {},
      ik: [],
      sockets: {},
      physics: {},
    },
  };
  assert.deepEqual(errorsByCase(cases), {
    'a bone name used twice': [
      {
        code: 'duplicate',
        path: 'bones[4].name',
        message:
          "bones[4] repeats the bone name 'knee' of bones[2]: rename one of them, since everything refers to bones by name.",
      },
      {
        code: 'unknown-ref',
        path: 'slots[2].bone',
        message:
          "slots[2] 'mark' sits on bone 'spur', which is not a bone: use one of 'root', 'hip', 'knee', 'foot'.",
      },
    ],
    'no bones at all': [
      {
        code: 'invalid',
        path: 'bones',
        message:
          "bones is empty: a rig needs a root bone, such as { name: 'root', parent: null, x: 0, y: 0, rotation: 0, length: 0 }.",
      },
    ],
    'setup values out of range': [
      {
        code: 'invalid',
        path: 'bones[1].x',
        message: 'bones[1].x is NaN: write a finite number of px.',
      },
      {
        code: 'invalid',
        path: 'bones[1].scaleY',
        message: 'bones[1].scaleY is Infinity: write a finite scale factor.',
      },
      {
        code: 'invalid',
        path: 'bones[2].length',
        message:
          "bones[2].length is -3: a bone's length is the distance to its tip, 0 px or more.",
      },
    ],
    'the root after another bone': [
      {
        code: 'order',
        path: 'bones[1]',
        message:
          "bones[1] 'root' is the root (parent null) but comes after bones[0] 'hip': move 'root' to the front of bones, since the root is solved first.",
      },
    ],
    'a second bone without a parent': [
      {
        code: 'orphan',
        path: 'bones[3].parent',
        message:
          "bones[3] 'foot' has no parent, but only one bone may be the root ('root'): set its parent to 'root' or to the bone it hangs from.",
      },
    ],
    'no bone without a parent': [
      {
        code: 'invalid',
        path: 'bones[0].parent',
        message:
          'no bone has parent null, so the rig has no root: set bones[0].parent to null, or add a root bone at the front of bones.',
      },
      {
        code: 'cycle',
        path: 'bones[0].parent',
        message:
          "bones 'root' → 'foot' → 'root' form a parent cycle, so none of them reaches the root: set bones[0]'s parent to null, so it is the root.",
      },
    ],
    'a parent name with a typo': [
      {
        code: 'unknown-ref',
        path: 'bones[2].parent',
        message:
          "bones[2] 'knee' names parent 'hipp', which is not a bone: did you mean 'hip'?",
      },
    ],
    'a parent cycle': [
      {
        code: 'cycle',
        path: 'bones[1].parent',
        message:
          "bones 'hip' → 'spur' → 'knee' → 'hip' form a parent cycle, so none of them reaches the root: point one of their parents at a bone that reaches the root, such as 'root'.",
      },
    ],
    'a bone before its parent': [
      {
        code: 'order',
        path: 'bones[1]',
        message:
          "bones[1] 'knee' comes before its parent 'hip' (bones[2]): move it after 'hip', since a parent is solved before its children.",
      },
    ],
    'more bones than a rig can index': [
      {
        code: 'invalid',
        path: 'bones',
        message:
          'bones holds 32768 bones, more than the 32767 a rig can index: split the rig in two.',
      },
    ],
  });
});
