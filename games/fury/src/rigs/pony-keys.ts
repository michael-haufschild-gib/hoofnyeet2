/**
 * How the pony's moves are written: each key at a fraction of its move,
 * eased by a few named curves, made into the rig's clips by ponyClip.
 */

import type {
  BoneChannel,
  ClipDef,
  Curve,
  Timeline,
} from '../../../../packages/rig/src/index';

/** The bones a move turns or moves. */
type PonyBone =
  | 'body'
  | 'tail'
  | 'torso'
  | 'head'
  | 'backLeg1'
  | 'backLeg2'
  | 'frontLeg1'
  | 'frontLeg2';

/** What a move's events announce, for sounds and dust. */
export type PonyCue =
  | 'footfall'
  | 'stumble'
  | 'paw'
  | 'rear'
  | 'stomp'
  | 'pant'
  | 'stamp'
  | 'snort';

/** A key: the fraction of the move it falls at, its value, and how it eases into the next. */
type Spot = readonly [at: number, v: number, curve?: Curve];

/** Channels keyed per bone: rotate in radians, x and y in px, all added to the setup pose. */
type Channels = Partial<Record<PonyBone, readonly Spot[]>>;

/** One move: its length (s), keyed channels, the attachments it shows and its cues. */
export interface PonyMoveKeys {
  readonly duration: number;
  readonly rotate?: Channels;
  readonly x?: Channels;
  readonly y?: Channels;
  readonly show?: Readonly<
    Record<string, readonly (readonly [number, string])[]>
  >;
  readonly cues?: readonly (readonly [number, PonyCue])[];
}

/** Slow out of a key and slow into the next, like a pendulum. */
export const SWING: Curve = [0.45, 0, 0.55, 1];
/** A wing drives early and coasts to a stop before folding back. */
export const EARLY_SWEEP: Curve = [0.2, 0, 0.58, 1];
/** A heavier stroke builds later but still slows for the reversal. */
export const LATE_SWEEP: Curve = [0.42, 0, 0.8, 1];
/** Quick out of a key, settling into the next: a snap. */
export const SNAP: Curve = [0.1, 0.75, 0.3, 1];
/** Slow out of a key, then fast into the next: a wind-up released. */
export const HEAVE: Curve = [0.55, 0, 0.9, 0.45];
/** Past the next key and back: overshoot. */
export const OVERSHOOT: Curve = [0.3, 1.5, 0.6, 1];

function channel(
  kind: BoneChannel,
  duration: number,
  channels: Channels | undefined,
): Timeline[] {
  return Object.entries(channels ?? {}).map(([bone, spots]) => ({
    kind,
    bone,
    keys: spots.map(([at, v, curve]) =>
      curve === undefined
        ? { t: at * duration, v }
        : { t: at * duration, v, curve },
    ),
  }));
}

/** A move's keys as the rig's clip, each fraction scaled to the move's duration. */
export function ponyClip(move: PonyMoveKeys): ClipDef {
  const d = move.duration;
  const shown = Object.entries(move.show ?? {}).map(([slot, keys]) => ({
    kind: 'attachment' as const,
    slot,
    keys: keys.map(([at, v]) => ({ t: at * d, v })),
  }));
  return {
    duration: d,
    timelines: [
      ...channel('rotate', d, move.rotate),
      ...channel('x', d, move.x),
      ...channel('y', d, move.y),
      ...shown,
    ],
    events: (move.cues ?? []).map(([at, name]) => ({ t: at * d, name })),
  };
}
