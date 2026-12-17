import assert from 'node:assert/strict';
import test from 'node:test';
import type { RigDef } from '../src/index.ts';
import { type Draft, errorsByCase, present, variant } from './support/draft.ts';

const kick = (d: Draft<RigDef>) => present(d.clips.kick, 'kick clip');

void test('compileRig reports every clip problem with its path and the fix: unknown targets, repeated timelines, keys out of the clip or out of order, curves, key values, draw orders and events', () => {
  const cases = {
    'a timeline on a bone name with a typo': variant((d) => {
      const rotate = present(kick(d).timelines[0], 'rotate');
      if (rotate.kind !== 'rotate') throw new Error('timeline 0 rotates');
      rotate.bone = 'hips';
    }),
    'a timeline on a slot name with a typo': variant((d) => {
      const tint = present(kick(d).timelines[6], 'rgba');
      if (tint.kind !== 'rgba') throw new Error('timeline 6 tints');
      tint.slot = 'chin';
    }),
    'two timelines for one channel': variant((d) => {
      const scale = present(kick(d).timelines[3], 'scaleX');
      if (scale.kind !== 'scaleX') throw new Error('timeline 3 scales');
      kick(d).timelines[3] = {
        kind: 'rotate',
        bone: scale.bone,
        keys: scale.keys,
      };
    }),
    'a timeline without keys': variant((d) => {
      present(kick(d).timelines[1], 'x').keys = [];
    }),
    'key times repeated, backwards, outside the clip and not finite': variant(
      (d) => {
        const rotate = present(kick(d).timelines[0], 'rotate');
        if (rotate.kind !== 'rotate') throw new Error('timeline 0 rotates');
        rotate.keys = [
          { t: 0.5, v: 0 },
          { t: 0.5, v: 1 },
          { t: 0.2, v: 1 },
          { t: 1.5, v: 0 },
          { t: -0.1, v: 0 },
          { t: Number.NaN, v: 0 },
        ];
      },
    ),
    'bezier handles that run time backwards or are not finite': variant((d) => {
      const rotate = present(kick(d).timelines[0], 'rotate');
      if (rotate.kind !== 'rotate') throw new Error('timeline 0 rotates');
      rotate.keys = [
        { t: 0, v: 0, curve: [1.5, 0, 0.5, 1] },
        { t: 1, v: 0, curve: [0.1, Number.NaN, 0.2, 1] },
      ];
    }),
    'key values out of range for their channel': variant((d) => {
      const [rotate, x, , scale, , , tint] = kick(d).timelines;
      if (
        rotate?.kind !== 'rotate' ||
        x?.kind !== 'x' ||
        scale?.kind !== 'scaleX' ||
        tint?.kind !== 'rgba'
      )
        throw new Error('the kick clip changed');
      rotate.keys = [{ t: 0, v: Number.NaN }];
      x.keys = [{ t: 0, v: Number.POSITIVE_INFINITY }];
      scale.keys = [{ t: 0, v: Number.NaN }];
      tint.keys = [{ t: 0, v: -1 }];
    }),
    'an attachment key no skin holds': variant((d) => {
      const shown = present(kick(d).timelines[7], 'attachment');
      if (shown.kind !== 'attachment')
        throw new Error('timeline 7 shows attachments');
      shown.keys = [
        { t: 0, v: 'shim' },
        { t: 1, v: null },
      ];
    }),
    'a draw order that repeats, misnames and leaves out slots': variant((d) => {
      const order = present(kick(d).timelines[8], 'drawOrder');
      if (order.kind !== 'drawOrder') throw new Error('timeline 8 orders');
      order.keys = [{ t: 0, v: ['shin', 'shin', 'marc'] }];
    }),
    'events unnamed, backwards, outside the clip and not finite': variant(
      (d) => {
        kick(d).events = [
          { t: 0.5, name: '' },
          { t: 0.25, name: 'early' },
          { t: 2, name: 'late' },
          { t: Number.NaN, name: 'never' },
        ];
      },
    ),
    'durations negative and not finite': variant((d) => {
      kick(d).duration = -1;
      present(d.clips.idle, 'idle').duration = Number.NaN;
    }),
  };
  assert.deepEqual(errorsByCase(cases), {
    'a timeline on a bone name with a typo': [
      {
        code: 'unknown-ref',
        path: 'clips.kick.timelines[0].bone',
        message:
          "clips.kick.timelines[0] drives rotate of bone 'hips', which is not a bone: did you mean 'hip'?",
      },
    ],
    'a timeline on a slot name with a typo': [
      {
        code: 'unknown-ref',
        path: 'clips.kick.timelines[6].slot',
        message:
          "clips.kick.timelines[6] drives rgba of slot 'chin', which is not a slot: did you mean 'shin'?",
      },
    ],
    'two timelines for one channel': [
      {
        code: 'duplicate',
        path: 'clips.kick.timelines[3]',
        message:
          "clips.kick.timelines[3] drives rotate of bone 'hip' again, as timelines[0] does: merge their keys into one timeline.",
      },
    ],
    'a timeline without keys': [
      {
        code: 'invalid',
        path: 'clips.kick.timelines[1].keys',
        message:
          'clips.kick.timelines[1].keys is empty: give the timeline at least one key, or delete it.',
      },
    ],
    'key times repeated, backwards, outside the clip and not finite': [
      {
        code: 'order',
        path: 'clips.kick.timelines[0].keys[1].t',
        message:
          'clips.kick.timelines[0].keys[1].t is 0.5, not after keys[0].t 0.5: list keys in increasing t, one key per moment.',
      },
      {
        code: 'order',
        path: 'clips.kick.timelines[0].keys[2].t',
        message:
          'clips.kick.timelines[0].keys[2].t is 0.2, not after keys[1].t 0.5: list keys in increasing t, one key per moment.',
      },
      {
        code: 'invalid',
        path: 'clips.kick.timelines[0].keys[3].t',
        message:
          'clips.kick.timelines[0].keys[3].t is 1.5, after the clip ends at 1 s: move the key into the clip, or lengthen its duration.',
      },
      {
        code: 'invalid',
        path: 'clips.kick.timelines[0].keys[4].t',
        message:
          'clips.kick.timelines[0].keys[4].t is -0.1, before the clip starts at 0 s: move the key to 0 or later.',
      },
      {
        code: 'invalid',
        path: 'clips.kick.timelines[0].keys[5].t',
        message:
          'clips.kick.timelines[0].keys[5].t is NaN: write a finite number of seconds.',
      },
    ],
    'bezier handles that run time backwards or are not finite': [
      {
        code: 'invalid',
        path: 'clips.kick.timelines[0].keys[0].curve',
        message:
          'clips.kick.timelines[0].keys[0].curve has handle x values 1.5 and 0.5: keep both in 0..1, since they are fractions of the time between keys and time must run forward.',
      },
      {
        code: 'invalid',
        path: 'clips.kick.timelines[0].keys[1].curve[1]',
        message:
          'clips.kick.timelines[0].keys[1].curve[1] is NaN: write a finite curve handle.',
      },
    ],
    'key values out of range for their channel': [
      {
        code: 'invalid',
        path: 'clips.kick.timelines[0].keys[0].v',
        message:
          'clips.kick.timelines[0].keys[0].v is NaN: write a finite number of radians.',
      },
      {
        code: 'invalid',
        path: 'clips.kick.timelines[1].keys[0].v',
        message:
          'clips.kick.timelines[1].keys[0].v is Infinity: write a finite number of px.',
      },
      {
        code: 'invalid',
        path: 'clips.kick.timelines[3].keys[0].v',
        message:
          'clips.kick.timelines[3].keys[0].v is NaN: write a finite scale factor.',
      },
      {
        code: 'invalid',
        path: 'clips.kick.timelines[6].keys[0].v',
        message:
          'clips.kick.timelines[6].keys[0].v is -1: write a whole number from 0 to 0xffffffff, as 0xRRGGBBAA (0xffffffff draws the image as it is).',
      },
    ],
    'an attachment key no skin holds': [
      {
        code: 'unknown-ref',
        path: 'clips.kick.timelines[7].keys[0].v',
        message:
          "clips.kick.timelines[7].keys[0].v shows attachment 'shim', which no skin holds for slot 'shin': did you mean 'shin'? Add it under the slot in a skin, or write null to hide the slot.",
      },
    ],
    'a draw order that repeats, misnames and leaves out slots': [
      {
        code: 'duplicate',
        path: 'clips.kick.timelines[8].keys[0].v[1]',
        message:
          "clips.kick.timelines[8].keys[0].v[1] repeats slot 'shin': list every slot exactly once, back to front.",
      },
      {
        code: 'unknown-ref',
        path: 'clips.kick.timelines[8].keys[0].v[2]',
        message:
          "clips.kick.timelines[8].keys[0].v[2] names 'marc', which is not a slot: did you mean 'mark'?",
      },
      {
        code: 'invalid',
        path: 'clips.kick.timelines[8].keys[0].v',
        message:
          "clips.kick.timelines[8].keys[0].v leaves out 'leg', 'mark': list every slot exactly once, back to front, or write null for the setup order.",
      },
    ],
    'events unnamed, backwards, outside the clip and not finite': [
      {
        code: 'invalid',
        path: 'clips.kick.events[0].name',
        message:
          'clips.kick.events[0].name is empty: name the event, since listeners match it by name.',
      },
      {
        code: 'order',
        path: 'clips.kick.events[1].t',
        message:
          'clips.kick.events[1].t is 0.25, before events[0].t 0.5: list events in time order.',
      },
      {
        code: 'invalid',
        path: 'clips.kick.events[2].t',
        message:
          'clips.kick.events[2].t is 2, after the clip ends at 1 s: move the event into the clip, or lengthen its duration.',
      },
      {
        code: 'invalid',
        path: 'clips.kick.events[3].t',
        message:
          'clips.kick.events[3].t is NaN: write a finite number of seconds.',
      },
    ],
    'durations negative and not finite': [
      {
        code: 'invalid',
        path: 'clips.kick.duration',
        message: 'clips.kick.duration is -1: a clip lasts 0 s or more.',
      },
      {
        code: 'invalid',
        path: 'clips.idle.duration',
        message:
          'clips.idle.duration is NaN: write a finite number of seconds.',
      },
    ],
  });
});
