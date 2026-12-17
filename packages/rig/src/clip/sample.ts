/**
 * sample: a rig's pose from its tracks at a moment between sim ticks. It
 * starts from the setup pose, then lays each track over the ones below it,
 * track 0 first. On a replacing track each channel goes from the pose
 * below toward the crossfade lerp(outgoing, incoming, w) by the track's
 * alpha, where a clip that does not drive the channel gives the pose below;
 * an additive track adds each clip's offsets from the setup pose times
 * alpha and the clip's weight (w incoming, 1 - w outgoing). Tints blend as
 * on a replacing track whatever the mode. Discrete keys (attachments and
 * the draw order) follow a clip whose weight times alpha is at least half.
 */

import type { Pose } from '../pose.ts';
import type { ChannelTable, ClipTable, Rig } from '../rig.ts';
import { mixRgba, numberAt, rgbaAt, stepAt } from './curve.ts';
import { clipOf } from './tables.ts';
import { mixWeight, type Track } from './track.ts';

/** The weight at which a clip's attachments and draw order take over. */
const HALF = 0.5;

/**
 * `a` moved `w` of the way to `b`, exactly `b` at w 1, so a fade that
 * ends gives the bits the pose has once its outgoing clip is gone. @hot
 */
function towards(a: number, b: number, w: number): number {
  return w === 1 ? b : a + (b - a) * w;
}

/** Clip `name`'s table, or null for no clip. @hot */
function tableOf(r: Rig, name: string | null): ClipTable | null {
  return name === null ? null : clipOf(r.clips, r.id, name);
}

/**
 * Clip time `t` as the clip is sampled: wrapped into one pass when it
 * loops, else held at its last frame; 0 for no clip. @hot
 */
function clipTime(clip: ClipTable | null, t: number, loop: boolean): number {
  if (clip === null || !(t > 0)) return 0;
  if (loop && clip.duration > 0) return t % clip.duration;
  return Math.min(t, clip.duration);
}

/** A bone channel's value in its clip at `t`: the setup value with the keys applied. @hot */
function channelValue(r: Rig, channel: ChannelTable, t: number): number {
  const setup = r.setup[channel.at] ?? 0;
  const v = numberAt(channel, t);
  return channel.combine === 'add' ? setup + v : setup * v;
}

/** The channel of `clip` that drives Pose.local index `at`, if any. @hot */
function channelIn(
  clip: ClipTable | null,
  at: number,
): ChannelTable | undefined {
  const index = clip === null ? -1 : (clip.channelOf[at] ?? -1);
  return index < 0 ? undefined : clip?.channels[index];
}

/**
 * Replaces the channels the incoming clip drives: from the outgoing clip's
 * value (or the pose's, when it does not drive one) to the incoming one's
 * by `w`, then over the pose by `alpha`. @hot
 */
function replaceTo(
  r: Rig,
  to: ClipTable,
  toT: number,
  from: ClipTable | null,
  fromT: number,
  w: number,
  alpha: number,
  local: Float64Array,
): void {
  for (let i = 0; i < to.channels.length; i += 1) {
    const channel = to.channels[i];
    if (channel === undefined) continue;
    const base = local[channel.at] ?? 0;
    const outgoing = channelIn(from, channel.at);
    const f = outgoing === undefined ? base : channelValue(r, outgoing, fromT);
    const target = towards(f, channelValue(r, channel, toT), w);
    local[channel.at] = towards(base, target, alpha);
  }
}

/**
 * Replaces the channels only the outgoing clip drives: from its value back
 * to the pose's by `w`, then over the pose by `alpha`. @hot
 */
function replaceFrom(
  r: Rig,
  from: ClipTable,
  fromT: number,
  to: ClipTable | null,
  w: number,
  alpha: number,
  local: Float64Array,
): void {
  for (let i = 0; i < from.channels.length; i += 1) {
    const channel = from.channels[i];
    if (channel === undefined || channelIn(to, channel.at) !== undefined)
      continue;
    const base = local[channel.at] ?? 0;
    const target = towards(channelValue(r, channel, fromT), base, w);
    local[channel.at] = towards(base, target, alpha);
  }
}

/**
 * Adds each channel's offset from the setup pose in `clip` at `t`, times
 * `weight`: keys for rotate, x, y and shearX are the offset, scale keys
 * give setup times (key - 1). @hot
 */
function addChannels(
  r: Rig,
  clip: ClipTable | null,
  t: number,
  weight: number,
  local: Float64Array,
): void {
  if (clip === null || weight === 0) return;
  for (let i = 0; i < clip.channels.length; i += 1) {
    const channel = clip.channels[i];
    if (channel === undefined) continue;
    const offset = channelValue(r, channel, t) - (r.setup[channel.at] ?? 0);
    local[channel.at] = (local[channel.at] ?? 0) + offset * weight;
  }
}

/** The tint `clip` gives slot `slot` at `t`, or `base` when it gives none. @hot */
function tintIn(
  clip: ClipTable | null,
  t: number,
  slot: number,
  base: number,
): number {
  const index = clip === null ? -1 : (clip.tintOf[slot] ?? -1);
  const tint = index < 0 ? undefined : clip?.tints[index];
  return tint === undefined ? base : rgbaAt(tint, t);
}

/** True when either clip has a tint timeline. @hot */
function tints(to: ClipTable | null, from: ClipTable | null): boolean {
  return (to?.tints.length ?? 0) + (from?.tints.length ?? 0) > 0;
}

/**
 * Blends the tints either clip drives as replaceTo and replaceFrom blend
 * channels, on additive tracks too, byte by byte; tints are compared as
 * mixRgba's signed integers. @hot
 */
function blendTints(
  to: ClipTable | null,
  toT: number,
  from: ClipTable | null,
  fromT: number,
  w: number,
  alpha: number,
  rgba: Uint32Array,
): void {
  if (!tints(to, from)) return;
  for (let slot = 0; slot < rgba.length; slot += 1) {
    const base = (rgba[slot] ?? 0) | 0;
    const incoming = tintIn(to, toT, slot, base);
    const outgoing = tintIn(from, fromT, slot, base);
    if (incoming !== base || outgoing !== base)
      rgba[slot] = mixRgba(base, mixRgba(outgoing, incoming, w), alpha);
  }
}

/**
 * Shows `clip`'s attachment keys at `t` on the pose and returns its draw
 * order there, or `order` when it has no draw-order keys. @hot
 */
function showClip(
  clip: ClipTable | null,
  t: number,
  attachment: Int16Array,
  order: Uint8Array,
): Uint8Array {
  if (clip === null) return order;
  for (let i = 0; i < clip.attachments.length; i += 1) {
    const keys = clip.attachments[i];
    if (keys !== undefined) attachment[keys.slot] = stepAt(keys, t);
  }
  if (clip.drawOrder === null) return order;
  return clip.orders[stepAt(clip.drawOrder, t)] ?? order;
}

/** Lays a track's bone channels over the pose, replacing or adding. @hot */
function layChannels(
  r: Rig,
  track: Track,
  to: ClipTable | null,
  toT: number,
  from: ClipTable | null,
  fromT: number,
  w: number,
  local: Float64Array,
): void {
  const alpha = track.alpha;
  if (track.additive) {
    addChannels(r, to, toT, alpha * w, local);
    addChannels(r, from, fromT, alpha * (1 - w), local);
    return;
  }
  if (to !== null) replaceTo(r, to, toT, from, fromT, w, alpha, local);
  if (from !== null) replaceFrom(r, from, fromT, to, w, alpha, local);
}

/**
 * Lays one track over the pose and returns the draw order in force after
 * it: the outgoing clip's discrete keys apply while it weighs at least
 * half, then the incoming clip's, so the incoming one wins a tie. @hot
 */
function layTrack(
  r: Rig,
  track: Track,
  aheadS: number,
  out: Pose,
  order: Uint8Array,
): Uint8Array {
  const alpha = track.alpha;
  const to = tableOf(r, track.clip);
  const from = tableOf(r, track.from);
  if (!(alpha > 0) || (to === null && from === null)) return order;
  const toT = clipTime(to, track.time + aheadS * track.speed, track.loop);
  const fromT = clipTime(
    from,
    track.fromTime + aheadS * track.fromSpeed,
    track.fromLoop,
  );
  const w = mixWeight(track, aheadS);
  layChannels(r, track, to, toT, from, fromT, w, out.local);
  blendTints(to, toT, from, fromT, w, alpha, out.rgba);
  let shown = order;
  if (alpha * (1 - w) >= HALF)
    shown = showClip(from, fromT, out.attachment, shown);
  if (alpha * w >= HALF) shown = showClip(to, toT, out.attachment, shown);
  return shown;
}

/** Writes `order` into the pose, setting orderChanged only when it differs. @hot */
function writeOrder(out: Pose, order: Uint8Array): void {
  for (let i = 0; i < out.order.length; i += 1) {
    const slot = order[i] ?? i;
    if (out.order[i] === slot) continue;
    out.order[i] = slot;
    out.orderChanged = true;
  }
}

/**
 * Writes the pose `tracks` give `r` at `aheadS` seconds past the last
 * tick (the frame's interpolation alpha / hz) into `out`'s local channels,
 * attachments, tints and draw order, from the setup pose up. Reads the
 * tracks without changing them, so the same tracks and aheadS always give
 * the same pose, and sampling 1 / hz ahead gives bit for bit the pose the
 * next advance at hz reaches, a fade's last tick included. Bone channels
 * blend as plain numbers, with no shortest-way wrap, so write key angles
 * the short way round; tints blend per byte; orderChanged is set only when
 * the draw order differs from the one `out` held. No world matrix is
 * written: Procedural layers and solveIk go on top, then solveWorld.
 * Throws a RangeError for a clip the rig does not have. @hot
 */
export function sample(
  r: Rig,
  tracks: readonly Track[],
  aheadS: number,
  out: Pose,
): void {
  out.local.set(r.setup);
  out.attachment.set(r.setupAttachment);
  out.rgba.set(r.setupRgba);
  let order = r.setupOrder;
  for (let i = 0; i < tracks.length; i += 1) {
    const track = tracks[i];
    if (track !== undefined) order = layTrack(r, track, aheadS, out, order);
  }
  writeOrder(out, order);
}
