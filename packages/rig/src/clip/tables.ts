/**
 * Clip tables (ClipTable in rig.ts): each clip of a RigDef flattened once,
 * at compile time, into typed arrays the sampler walks by index, with
 * lookups from each bone channel and slot tint to the timeline that drives
 * it, which crossfades use to pair the channels of two clips.
 */

import type {
  BoneChannel,
  ClipDef,
  Curve,
  Key,
  RigDef,
  RigId,
  Timeline,
} from '../def.ts';
import { suggestName } from '../error.ts';
import { LOCAL_OFFSET, POSE_STRIDE } from '../pose.ts';
import {
  type ChannelTable,
  type ClipTable,
  CURVE_CODE,
  type KeyTable,
  type SlotTable,
} from '../rig.ts';

/** The names a clip's timelines resolve against, and the setup draw order. */
export interface ClipRefs {
  readonly boneIndex: ReadonlyMap<string, number>;
  readonly slotIndex: ReadonlyMap<string, number>;
  readonly attachmentIndex: ReadonlyMap<string, number>;
  readonly setupOrder: Uint8Array;
}

function curveCode(curve: Curve | undefined): number {
  if (curve === 'stepped') return CURVE_CODE.stepped;
  return typeof curve === 'object' ? CURVE_CODE.bezier : CURVE_CODE.linear;
}

/** `keys` as a KeyTable, each value turned into a number by `value`. */
function keyTable<V>(
  keys: readonly Key<V>[],
  value: (v: V, i: number) => number,
): KeyTable {
  const handles = new Float64Array(keys.length * 4);
  keys.forEach((key, i) => {
    if (typeof key.curve === 'object') handles.set(key.curve, i * 4);
  });
  return {
    times: Float64Array.from(keys, (key) => key.t),
    values: Float64Array.from(keys, (key, i) => value(key.v, i)),
    curves: Uint8Array.from(keys, (key) => curveCode(key.curve)),
    handles,
  };
}

/** The draw order a key lists, as slot indexes; the setup order for null. */
function orderOf(names: readonly string[] | null, refs: ClipRefs): Uint8Array {
  if (names === null) return refs.setupOrder;
  return Uint8Array.from(names, (name) => refs.slotIndex.get(name) ?? 0);
}

/** A timeline of one kind of Timeline. */
type TimelineOf<K extends Timeline['kind']> = Extract<Timeline, { kind: K }>;

function channelTable(
  timeline: TimelineOf<BoneChannel>,
  refs: ClipRefs,
): ChannelTable {
  const bone = refs.boneIndex.get(timeline.bone) ?? 0;
  const scales = timeline.kind === 'scaleX' || timeline.kind === 'scaleY';
  return {
    ...keyTable(timeline.keys, (v) => v),
    at: bone * POSE_STRIDE + LOCAL_OFFSET[timeline.kind],
    combine: scales ? 'multiply' : 'add',
  };
}

function tintTable(timeline: TimelineOf<'rgba'>, refs: ClipRefs): SlotTable {
  const slot = refs.slotIndex.get(timeline.slot) ?? 0;
  return { ...keyTable(timeline.keys, (v) => v), slot };
}

function attachmentTable(
  timeline: TimelineOf<'attachment'>,
  refs: ClipRefs,
): SlotTable {
  const slot = refs.slotIndex.get(timeline.slot) ?? 0;
  const index = (name: string | null): number =>
    name === null ? -1 : (refs.attachmentIndex.get(name) ?? -1);
  return { ...keyTable(timeline.keys, index), slot };
}

/** A clip's timelines as tables, grouped by what they drive. */
function sortTimelines(timelines: readonly Timeline[], refs: ClipRefs) {
  const channels: ChannelTable[] = [];
  const tints: SlotTable[] = [];
  const attachments: SlotTable[] = [];
  let drawOrder: KeyTable | null = null;
  let orders: readonly Uint8Array[] = [];
  for (const timeline of timelines) {
    switch (timeline.kind) {
      case 'drawOrder':
        drawOrder = keyTable(timeline.keys, (_, i) => i);
        orders = timeline.keys.map((key) => orderOf(key.v, refs));
        break;
      case 'attachment':
        attachments.push(attachmentTable(timeline, refs));
        break;
      case 'rgba':
        tints.push(tintTable(timeline, refs));
        break;
      default:
        channels.push(channelTable(timeline, refs));
    }
  }
  return { channels, tints, attachments, drawOrder, orders };
}

/** For each of `size` targets, the index of the table driving it, or -1. */
function lookup(targets: readonly number[], size: number): Int32Array {
  const of = new Int32Array(size).fill(-1);
  targets.forEach((target, i) => {
    of[target] = i;
  });
  return of;
}

function clipTable(name: string, clip: ClipDef, refs: ClipRefs): ClipTable {
  const sorted = sortTimelines(clip.timelines, refs);
  return {
    name,
    duration: clip.duration,
    ...sorted,
    channelOf: lookup(
      sorted.channels.map((channel) => channel.at),
      refs.boneIndex.size * POSE_STRIDE,
    ),
    tintOf: lookup(
      sorted.tints.map((tint) => tint.slot),
      refs.slotIndex.size,
    ),
    events: clip.events ?? [],
  };
}

/** Every clip of a checked definition as a ClipTable, by name. */
export function compileClips(
  def: RigDef,
  refs: ClipRefs,
): ReadonlyMap<string, ClipTable> {
  return new Map(
    Object.entries(def.clips).map(([name, clip]) => [
      name,
      clipTable(name, clip, refs),
    ]),
  );
}

/** The error for a track that plays a clip the rig lacks. */
function unknownClip(
  clips: ReadonlyMap<string, ClipTable>,
  rig: RigId,
  name: string,
): RangeError {
  return new RangeError(
    `A track plays clip '${name}', which rig '${rig}' does not have: ${suggestName(name, [...clips.keys()])}`,
  );
}

/**
 * The table of clip `name`, or a thrown RangeError naming the nearest clip
 * the rig has. @hot
 */
export function clipOf(
  clips: ReadonlyMap<string, ClipTable>,
  rig: RigId,
  name: string,
): ClipTable {
  const table = clips.get(name);
  if (table === undefined) throw unknownClip(clips, rig, name);
  return table;
}
