/**
 * compileRig's checks of clips: what each timeline drives, its keys (times
 * inside the clip and increasing, values in range, curves that run forward)
 * and the clip's events.
 */

import type { NameTable } from './check-bones.ts';
import { checkRgba, type HeldAttachments } from './check-slots.ts';
import type {
  ClipDef,
  ClipEvent,
  Curve,
  Key,
  RigDef,
  Timeline,
} from './def.ts';
import { member, type RigErrors, suggestName } from './error.ts';

/** The names a clip may refer to. */
interface Refs {
  readonly bones: NameTable;
  readonly slots: NameTable;
  readonly held: HeldAttachments;
}

/** The bone or slot a timeline drives, or null for the draw order. */
function targetOf(
  timeline: Timeline,
): { readonly field: 'bone' | 'slot'; readonly name: string } | null {
  if (timeline.kind === 'drawOrder') return null;
  if (timeline.kind === 'rgba' || timeline.kind === 'attachment')
    return { field: 'slot', name: timeline.slot };
  return { field: 'bone', name: timeline.bone };
}

/** A timeline's channel and target, as messages and duplicate checks name it. */
function driven(timeline: Timeline): string {
  const target = targetOf(timeline);
  if (target === null) return 'the draw order';
  return `${timeline.kind} of ${target.field} '${target.name}'`;
}

/** Reports a timeline target that is not a bone or slot; the slot's index, or -1. */
function checkTarget(
  timeline: Timeline,
  at: string,
  refs: Refs,
  errors: RigErrors,
): number {
  const target = targetOf(timeline);
  if (target === null) return -1;
  const table = target.field === 'slot' ? refs.slots : refs.bones;
  const index = table.index.get(target.name);
  if (index === undefined) {
    errors.add(
      'unknown-ref',
      `${at}.${target.field}`,
      `${at} drives ${driven(timeline)}, which is not a ${target.field}: ${suggestName(target.name, table.names)}`,
    );
    return -1;
  }
  return target.field === 'slot' ? index : -1;
}

function checkCurve(curve: Curve, at: string, errors: RigErrors) {
  if (typeof curve === 'string') return;
  const finite = curve.map((v, i) =>
    errors.finite(`${at}[${i}]`, v, 'a finite curve handle'),
  );
  if (finite.includes(false)) return;
  const [x1, , x2] = curve;
  if (x1 >= 0 && x1 <= 1 && x2 >= 0 && x2 <= 1) return;
  errors.add(
    'invalid',
    at,
    `${at} has handle x values ${x1} and ${x2}: keep both in 0..1, since they are fractions of the time between keys and time must run forward.`,
  );
}

/** Reports a moment outside the clip's 0..duration; true when it is inside. */
function checkMoment(
  t: number,
  at: string,
  duration: number,
  what: 'key' | 'event',
  errors: RigErrors,
): boolean {
  if (t < 0) {
    errors.add(
      'invalid',
      at,
      `${at} is ${t}, before the clip starts at 0 s: move the ${what} to 0 or later.`,
    );
    return false;
  }
  if (t <= duration) return true;
  errors.add(
    'invalid',
    at,
    `${at} is ${t}, after the clip ends at ${duration} s: move the ${what} into the clip, or lengthen its duration.`,
  );
  return false;
}

/** Reports key times outside 0..duration or not increasing, and bad curves. */
function checkTimes(
  keys: readonly Key<unknown>[],
  at: string,
  duration: number,
  errors: RigErrors,
) {
  if (keys.length === 0) {
    errors.add(
      'invalid',
      `${at}.keys`,
      `${at}.keys is empty: give the timeline at least one key, or delete it.`,
    );
    return;
  }
  keys.forEach((key, i) => {
    const t = `${at}.keys[${i}].t`;
    const previous = keys[i - 1]?.t ?? -Number.MAX_VALUE;
    if (key.curve !== undefined)
      checkCurve(key.curve, `${at}.keys[${i}].curve`, errors);
    if (!errors.finite(t, key.t, 'a finite number of seconds')) return;
    if (!checkMoment(key.t, t, duration, 'key', errors)) return;
    if (key.t <= previous)
      errors.add(
        'order',
        t,
        `${t} is ${key.t}, not after keys[${i - 1}].t ${previous}: list keys in increasing t, one key per moment.`,
      );
  });
}

/** Reports a draw order that is not every slot exactly once. */
function checkOrderList(
  order: readonly string[],
  at: string,
  slots: NameTable,
  errors: RigErrors,
) {
  const seen = new Set<string>();
  order.forEach((name, j) => {
    if (!slots.index.has(name))
      errors.add(
        'unknown-ref',
        `${at}[${j}]`,
        `${at}[${j}] names '${name}', which is not a slot: ${suggestName(name, slots.names)}`,
      );
    else if (seen.has(name))
      errors.add(
        'duplicate',
        `${at}[${j}]`,
        `${at}[${j}] repeats slot '${name}': list every slot exactly once, back to front.`,
      );
    seen.add(name);
  });
  const missing = slots.names.filter((name) => !seen.has(name));
  if (missing.length > 0)
    errors.add(
      'invalid',
      at,
      `${at} leaves out ${missing.map((name) => `'${name}'`).join(', ')}: list every slot exactly once, back to front, or write null for the setup order.`,
    );
}

/** The unit a bone channel's key values are in, for messages. */
function unitOf(
  kind: 'rotate' | 'x' | 'y' | 'scaleX' | 'scaleY' | 'shearX',
): string {
  if (kind === 'rotate' || kind === 'shearX')
    return 'a finite number of radians';
  return kind === 'x' || kind === 'y'
    ? 'a finite number of px'
    : 'a finite scale factor';
}

/** Reports key values out of range for the timeline's kind. */
function checkValues(
  timeline: Timeline,
  at: string,
  slot: number,
  refs: Refs,
  errors: RigErrors,
) {
  const v = (i: number) => `${at}.keys[${i}].v`;
  switch (timeline.kind) {
    case 'drawOrder':
      timeline.keys.forEach((key, i) => {
        if (key.v !== null) checkOrderList(key.v, v(i), refs.slots, errors);
      });
      return;
    case 'attachment': {
      const held = slot >= 0 ? refs.held[slot] : undefined;
      timeline.keys.forEach((key, i) => {
        if (key.v !== null)
          checkAttachmentName(key.v, v(i), timeline.slot, held, errors);
      });
      return;
    }
    case 'rgba':
      timeline.keys.forEach((key, i) => checkRgba(key.v, v(i), errors));
      return;
    default: {
      const unit = unitOf(timeline.kind);
      timeline.keys.forEach((key, i) => errors.finite(v(i), key.v, unit));
    }
  }
}

function checkAttachmentName(
  name: string,
  at: string,
  slot: string,
  held: ReadonlySet<string> | undefined,
  errors: RigErrors,
) {
  if (held === undefined || held.has(name)) return;
  errors.add(
    'unknown-ref',
    at,
    `${at} shows attachment '${name}', which no skin holds for slot '${slot}': ${suggestName(name, [...held])} Add it under the slot in a skin, or write null to hide the slot.`,
  );
}

function checkEvents(
  events: readonly ClipEvent[],
  at: string,
  duration: number,
  errors: RigErrors,
) {
  events.forEach((event, i) => {
    const e = `${at}.events[${i}]`;
    const previous = events[i - 1]?.t ?? -Number.MAX_VALUE;
    if (event.name === '')
      errors.add(
        'invalid',
        `${e}.name`,
        `${e}.name is empty: name the event, since listeners match it by name.`,
      );
    if (!errors.finite(`${e}.t`, event.t, 'a finite number of seconds')) return;
    if (!checkMoment(event.t, `${e}.t`, duration, 'event', errors)) return;
    if (event.t < previous)
      errors.add(
        'order',
        `${e}.t`,
        `${e}.t is ${event.t}, before events[${i - 1}].t ${previous}: list events in time order.`,
      );
  });
}

/** The clip's duration when it is valid, else a bound no key time passes. */
function checkDuration(clip: ClipDef, at: string, errors: RigErrors): number {
  const d = `${at}.duration`;
  if (!errors.finite(d, clip.duration, 'a finite number of seconds'))
    return Number.MAX_VALUE;
  if (clip.duration >= 0) return clip.duration;
  errors.add(
    'invalid',
    d,
    `${d} is ${clip.duration}: a clip lasts 0 s or more.`,
  );
  return Number.MAX_VALUE;
}

function checkClip(clip: ClipDef, at: string, refs: Refs, errors: RigErrors) {
  const duration = checkDuration(clip, at, errors);
  const first = new Map<string, number>();
  clip.timelines.forEach((timeline, i) => {
    const t = `${at}.timelines[${i}]`;
    const slot = checkTarget(timeline, t, refs, errors);
    const target = driven(timeline);
    const earlier = first.get(target);
    if (earlier === undefined) first.set(target, i);
    else
      errors.add(
        'duplicate',
        t,
        `${t} drives ${target} again, as timelines[${earlier}] does: merge their keys into one timeline.`,
      );
    checkTimes(timeline.keys, t, duration, errors);
    checkValues(timeline, t, slot, refs, errors);
  });
  checkEvents(clip.events ?? [], at, duration, errors);
}

/** Checks every clip against the rig's bones, slots and skins. */
export function checkClips(def: RigDef, refs: Refs, errors: RigErrors): void {
  for (const [name, clip] of Object.entries(def.clips))
    checkClip(clip, member('clips', name), refs, errors);
}
