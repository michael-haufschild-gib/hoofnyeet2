/**
 * parseRigDef: a rig definition read from JSON, checked field by field
 * against the RigDef form before anything trusts it.
 */

import { err, ok, type Result } from '@kiln/core';
import type { RigDef } from './def.ts';
import { type RigError, RigErrors } from './error.ts';
import {
  either,
  listOf,
  nullable,
  numberShape,
  objectOf,
  oneOf,
  recordOf,
  type Shape,
  stringShape,
  tupleOf,
  unionOf,
} from './shape.ts';

const px = numberShape('a number of px');
const radians = numberShape('a number of radians');
const seconds = numberShape('a number of seconds');
const factor = numberShape('a scale factor');
const fraction = numberShape('a fraction from 0 to 1');
const rgba = numberShape('a tint as 0xRRGGBBAA');
const name = stringShape('a name in quotes');
const point = tupleOf([px, px], 'a point [x, y] in px');

const BONE = objectOf(
  'a bone',
  {
    name,
    parent: nullable(name),
    x: px,
    y: px,
    rotation: radians,
    scaleX: factor,
    scaleY: factor,
    shearX: radians,
    length: px,
    inherit: oneOf(['normal', 'noRotation', 'noScale']),
  },
  ['scaleX', 'scaleY', 'shearX', 'inherit'],
);

const SLOT = objectOf(
  'a slot',
  {
    name,
    bone: name,
    attachment: nullable(name),
    rgba,
    blend: oneOf(['normal', 'add']),
  },
  ['rgba', 'blend'],
);

const ATTACHMENT = unionOf(
  'type',
  {
    region: objectOf('a region attachment', {
      type: oneOf(['region']),
      frame: name,
      x: px,
      y: px,
      rotation: radians,
      w: px,
      h: px,
      pivot: tupleOf(
        [fraction, fraction],
        'a pivot [x, y] as fractions of w and h',
      ),
    }),
    sliced: objectOf('a sliced attachment', {
      type: oneOf(['sliced']),
      frame: name,
      from: point,
      to: point,
      w: px,
    }),
    point: objectOf('a point attachment', {
      type: oneOf(['point']),
      x: px,
      y: px,
      rotation: radians,
    }),
    hull: objectOf('a hull attachment', {
      type: oneOf(['hull']),
      points: listOf(px, 'a list of x, y numbers in px'),
    }),
  },
  "an attachment with type 'region', 'sliced', 'point' or 'hull'",
);

const CURVE = either(
  oneOf(['stepped', 'linear']),
  tupleOf(
    [fraction, factor, fraction, factor],
    'a bezier [cx1, cy1, cx2, cy2]',
  ),
);

/** A key whose value has the form `value`. */
function key(value: Shape): Shape {
  return objectOf('a key', { t: seconds, v: value, curve: CURVE }, ['curve']);
}

/** A timeline of `kind` on a bone or slot (`target`), keyed by `value`. */
function timeline(
  kind: string,
  target: 'bone' | 'slot' | null,
  value: Shape,
): Shape {
  const fields: Record<string, Shape> = {
    kind: oneOf([kind]),
    keys: listOf(key(value), 'a list of keys'),
  };
  if (target !== null) fields[target] = name;
  return objectOf(`a ${kind} timeline`, fields);
}

const TIMELINE = unionOf(
  'kind',
  {
    rotate: timeline('rotate', 'bone', radians),
    x: timeline('x', 'bone', px),
    y: timeline('y', 'bone', px),
    scaleX: timeline('scaleX', 'bone', factor),
    scaleY: timeline('scaleY', 'bone', factor),
    shearX: timeline('shearX', 'bone', radians),
    rgba: timeline('rgba', 'slot', rgba),
    attachment: timeline('attachment', 'slot', nullable(name)),
    drawOrder: timeline(
      'drawOrder',
      null,
      nullable(listOf(name, 'a list of slot names')),
    ),
  },
  "a timeline with kind 'rotate', 'x', 'y', 'scaleX', 'scaleY', 'shearX', 'rgba', 'attachment' or 'drawOrder'",
);

const CLIP = objectOf(
  'a clip',
  {
    duration: seconds,
    timelines: listOf(TIMELINE, 'a list of timelines'),
    events: listOf(
      objectOf('an event', { t: seconds, name }),
      'a list of events',
    ),
  },
  ['events'],
);

const IK = objectOf('an IK constraint', {
  name,
  bones: listOf(name, 'a list of 1 or 2 bone names', 1, 2),
  target: name,
  bend: oneOf([1, -1]),
  mix: fraction,
});

const SOCKET = objectOf('a socket', {
  bone: name,
  x: px,
  y: px,
  rotation: radians,
});

const PHYSICS = objectOf(
  'a physics body',
  {
    shape: oneOf(['box', 'capsule', 'hull']),
    hull: name,
    limits: tupleOf([radians, radians], 'joint limits [min, max] in radians'),
    density: numberShape('a density above 0'),
  },
  ['hull', 'limits', 'density'],
);

const RIG = objectOf(
  'a rig definition',
  {
    id: stringShape(
      "a lowercase rig id, such as 'pony'",
      (text) => text !== '' && text === text.toLowerCase(),
    ),
    bones: listOf(BONE, 'a list of bones'),
    slots: listOf(SLOT, 'a list of slots'),
    skins: recordOf(
      recordOf(recordOf(ATTACHMENT, 'attachments by name'), 'slots by name'),
      'skins by name',
    ),
    clips: recordOf(CLIP, 'clips by name'),
    ik: listOf(IK, 'a list of IK constraints'),
    sockets: recordOf(SOCKET, 'sockets by name'),
    physics: recordOf(PHYSICS, 'physics bodies by bone name'),
  },
  ['ik', 'sockets', 'physics'],
);

/** True when `value` has the RigDef form; else `errors` says where it differs. */
function isRigDef(value: unknown, errors: RigErrors): value is RigDef {
  RIG.check(value, '', errors);
  return errors.list.length === 0;
}

/**
 * Reads a rig definition from parsed JSON. Checks the form only (field
 * names and types, the lowercase id, 1 or 2 IK bones), reporting every
 * field that differs with the form to write; compileRig then checks what
 * the names refer to and the values' ranges. On success the value itself
 * comes back, typed, so a definition written with JSON.stringify reads back
 * equal.
 */
export function parseRigDef(value: unknown): Result<RigDef, RigError[]> {
  const errors = new RigErrors();
  return isRigDef(value, errors) ? ok(value) : err(errors.list);
}
