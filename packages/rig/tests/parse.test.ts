import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compileRig,
  createPose,
  dumpPose,
  parseRigDef,
  type RigDef,
} from '../src/index.ts';
import { MINI, MINI_FRAMES } from './fixtures/mini.ts';
import { PONY, PONY_FRAMES } from './fixtures/pony.ts';

/** A field path into JSON data and the value to put there; undefined deletes it. */
type Edit = readonly [path: readonly (string | number)[], value: unknown];

/** MINI written to JSON and read back as plain data, after `edits`. */
function edited(...edits: readonly Edit[]): unknown {
  const d: unknown = JSON.parse(JSON.stringify(MINI));
  for (const [path, value] of edits) {
    const parent = path
      .slice(0, -1)
      .reduce<unknown>(
        (at, key) =>
          typeof at === 'object' && at !== null
            ? Reflect.get(at, key)
            : undefined,
        d,
      );
    const key = path.at(-1);
    if (typeof parent !== 'object' || parent === null || key === undefined)
      throw new Error(`MINI has no field ${path.join('.')}`);
    if (value === undefined) Reflect.deleteProperty(parent, key);
    else Reflect.set(parent, key, value);
  }
  return d;
}

/** The dump of a definition's setup pose, or its compile errors. */
function setupDump(def: RigDef, frames: ReadonlySet<string>): string {
  const compiled = compileRig(def, frames);
  if (!compiled.ok) return JSON.stringify(compiled.error);
  const r = compiled.value;
  return dumpPose(r, createPose(r));
}

void test('parseRigDef reads MINI and the pony back from JSON.stringify equal to the definitions, and they compile to the same setup pose', () => {
  const read = [MINI, PONY].map((def) =>
    parseRigDef(JSON.parse(JSON.stringify(def))),
  );
  assert.deepEqual(
    read.map((result) => (result.ok ? result.value : result.error)),
    [MINI, PONY],
  );
  const [mini, pony] = read;
  if (!mini?.ok || !pony?.ok) throw new Error('the round trip failed');
  assert.deepEqual(
    [setupDump(mini.value, MINI_FRAMES), setupDump(pony.value, PONY_FRAMES)],
    [setupDump(MINI, MINI_FRAMES), setupDump(PONY, PONY_FRAMES)],
  );
});

void test('parseRigDef reports every field of the wrong form with its path and the form to write instead, without compiling', () => {
  const cases: Record<string, unknown> = {
    'a list instead of an object': [],
    'a string instead of an object': 'pony',
    'an id with capitals': edited([['id'], 'Pony']),
    'missing required fields': edited(
      [['bones', 1, 'length'], undefined],
      [['clips'], undefined],
    ),
    'fields of the wrong type': edited(
      [['bones', 1, 'x'], '5'],
      [['bones', 2, 'parent'], 7],
      [['slots', 0, 'attachment'], false],
      [['bones', 0, 'inherit'], 'none'],
    ),
    'fields with names a bone or slot does not have': edited(
      [['bones', 1, 'rotaton'], 1],
      [['slots', 0, 'colour'], 1],
    ),
    'attachment types and timeline kinds that do not exist': edited(
      [['skins', 'default', 'leg', 'thigh', 'type'], 'sprite'],
      [['skins', 'default', 'mark', 'tip', 'type'], 'constructor'],
      [['clips', 'kick', 'timelines', 0, 'kind'], 'spin'],
    ),
    'lists of the wrong length or not lists': edited(
      [
        ['ik', 0, 'bones'],
        ['hip', 'knee', 'spur'],
      ],
      [['skins', 'default', 'leg', 'thigh', 'pivot'], [0.5]],
      [['slots'], {}],
    ),
    'records that are lists and lists that are null': edited(
      [['skins'], []],
      [['clips', 'kick', 'events'], null],
    ),
    'curves that are neither a name nor four handles': edited(
      [['clips', 'kick', 'timelines', 0, 'keys', 0, 'curve'], 'smooth'],
      [
        ['clips', 'kick', 'timelines', 0, 'keys', 1, 'curve'],
        [0, 1],
      ],
    ),
    'an IK bend and a physics shape outside their choices': edited(
      [['ik', 0, 'bend'], 0],
      [['physics', 'knee', 'shape'], 'ball'],
    ),
    'a draw order key that is a single name': edited([
      ['clips', 'kick', 'timelines', 8, 'keys', 0, 'v'],
      'shin',
    ]),
    'a skin entry under a name that is not an identifier': edited([
      ['skins', 'default', 'face:grin'],
      3,
    ]),
  };
  const errors = Object.fromEntries(
    Object.entries(cases).map(([name, value]) => {
      const result = parseRigDef(value);
      return [name, result.ok ? [] : result.error];
    }),
  );
  assert.deepEqual(errors, {
    'a list instead of an object': [
      {
        code: 'shape',
        path: '',
        message:
          'the definition is a list: write a rig definition, { id, bones, slots, skins, clips, ik, sockets, physics }.',
      },
    ],
    'a string instead of an object': [
      {
        code: 'shape',
        path: '',
        message:
          'the definition is the string "pony": write a rig definition, { id, bones, slots, skins, clips, ik, sockets, physics }.',
      },
    ],
    'an id with capitals': [
      {
        code: 'shape',
        path: 'id',
        message:
          'id is the string "Pony": write a lowercase rig id, such as \'pony\'.',
      },
    ],
    'missing required fields': [
      {
        code: 'shape',
        path: 'bones[1].length',
        message: 'bones[1].length is missing: add it, as a number of px.',
      },
      {
        code: 'shape',
        path: 'clips',
        message: 'clips is missing: add it, as clips by name.',
      },
    ],
    'fields of the wrong type': [
      {
        code: 'shape',
        path: 'bones[0].inherit',
        message:
          "bones[0].inherit is the string \"none\": write one of 'normal', 'noRotation', 'noScale'.",
      },
      {
        code: 'shape',
        path: 'bones[1].x',
        message: 'bones[1].x is the string "5": write a number of px.',
      },
      {
        code: 'shape',
        path: 'bones[2].parent',
        message:
          'bones[2].parent is the number 7: write null, or a name in quotes.',
      },
      {
        code: 'shape',
        path: 'slots[0].attachment',
        message:
          'slots[0].attachment is the boolean false: write null, or a name in quotes.',
      },
    ],
    'fields with names a bone or slot does not have': [
      {
        code: 'shape',
        path: 'bones[1].rotaton',
        message:
          "bones[1].rotaton is not a field of a bone: did you mean 'rotation'?",
      },
      {
        code: 'shape',
        path: 'slots[0].colour',
        message:
          "slots[0].colour is not a field of a slot: use one of 'name', 'bone', 'attachment', 'rgba', 'blend'.",
      },
    ],
    'attachment types and timeline kinds that do not exist': [
      {
        code: 'shape',
        path: 'skins.default.leg.thigh.type',
        message:
          "skins.default.leg.thigh.type is the string \"sprite\": write one of 'region', 'sliced', 'point', 'hull'.",
      },
      {
        code: 'shape',
        path: 'skins.default.mark.tip.type',
        message:
          "skins.default.mark.tip.type is the string \"constructor\": write one of 'region', 'sliced', 'point', 'hull'.",
      },
      {
        code: 'shape',
        path: 'clips.kick.timelines[0].kind',
        message:
          "clips.kick.timelines[0].kind is the string \"spin\": write one of 'rotate', 'x', 'y', 'scaleX', 'scaleY', 'shearX', 'rgba', 'attachment', 'drawOrder'.",
      },
    ],
    'lists of the wrong length or not lists': [
      {
        code: 'shape',
        path: 'slots',
        message: 'slots is an object: write a list of slots.',
      },
      {
        code: 'shape',
        path: 'skins.default.leg.thigh.pivot',
        message:
          'skins.default.leg.thigh.pivot holds 1 item: write a pivot [x, y] as fractions of w and h.',
      },
      {
        code: 'shape',
        path: 'ik[0].bones',
        message:
          'ik[0].bones holds 3 items: write a list of 1 or 2 bone names.',
      },
    ],
    'records that are lists and lists that are null': [
      {
        code: 'shape',
        path: 'skins',
        message: 'skins is a list: write skins by name.',
      },
      {
        code: 'shape',
        path: 'clips.kick.events',
        message: 'clips.kick.events is null: write a list of events.',
      },
    ],
    'curves that are neither a name nor four handles': [
      {
        code: 'shape',
        path: 'clips.kick.timelines[0].keys[0].curve',
        message:
          "clips.kick.timelines[0].keys[0].curve is the string \"smooth\": write one of 'stepped', 'linear', or a bezier [cx1, cy1, cx2, cy2].",
      },
      {
        code: 'shape',
        path: 'clips.kick.timelines[0].keys[1].curve',
        message:
          'clips.kick.timelines[0].keys[1].curve holds 2 items: write a bezier [cx1, cy1, cx2, cy2].',
      },
    ],
    'an IK bend and a physics shape outside their choices': [
      {
        code: 'shape',
        path: 'ik[0].bend',
        message: 'ik[0].bend is the number 0: write one of 1, -1.',
      },
      {
        code: 'shape',
        path: 'physics.knee.shape',
        message:
          "physics.knee.shape is the string \"ball\": write one of 'box', 'capsule', 'hull'.",
      },
    ],
    'a draw order key that is a single name': [
      {
        code: 'shape',
        path: 'clips.kick.timelines[8].keys[0].v',
        message:
          'clips.kick.timelines[8].keys[0].v is the string "shin": write null, or a list of slot names.',
      },
    ],
    'a skin entry under a name that is not an identifier': [
      {
        code: 'shape',
        path: 'skins.default["face:grin"]',
        message:
          'skins.default["face:grin"] is the number 3: write attachments by name.',
      },
    ],
  });
});

void test('parseRigDef leaves meaning to compileRig: a well-formed definition with an unknown parent reads back and fails to compile', () => {
  const value = edited([['bones', 2, 'parent'], 'hipp']);
  const read = parseRigDef(value);
  if (!read.ok) throw new Error(JSON.stringify(read.error));
  const compiled = compileRig(read.value);
  assert.deepEqual(compiled.ok ? [] : compiled.error.map((e) => e.path), [
    'bones[2].parent',
  ]);
});
