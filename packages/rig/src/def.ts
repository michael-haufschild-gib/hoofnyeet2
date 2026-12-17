/**
 * The rig definition: plain JSON data in Spine's model, written as code or
 * loaded from a file. Units are seconds, px and radians, with y pointing down
 * (a positive rotation turns clockwise on screen). Every name is a reference
 * by name; compileRig checks them all.
 */

/**
 * A rig's id: lowercase, as asset catalogs, pose dumps and file names spell
 * it (`'pony'`).
 */
export type RigId = Lowercase<string>;

/**
 * What a bone takes from its parent's world transform. Position always
 * follows the parent. 'noRotation' keeps the parent's scale but not its
 * rotation or reflection; 'noScale' keeps its rotation and reflection but not
 * its scale or shear (Spine's NoRotationOrReflection and NoScale).
 */
export type Inherit = 'normal' | 'noRotation' | 'noScale';

/** How a slot's attachment blends into what lies under it. */
export type Blend = 'normal' | 'add';

/**
 * One bone of the hierarchy, in its setup pose. The first bone is the root
 * (parent null); every other bone comes after its parent. The bone's own
 * axis is its local x: `length` px along it reaches the bone's tip, which
 * IK aims at a target.
 */
export interface BoneDef {
  readonly name: string;
  readonly parent: string | null;
  /** Offset from the parent, px in the parent's axes. */
  readonly x: number;
  readonly y: number;
  /** Radians from the parent's x axis. */
  readonly rotation: number;
  /** Stretch along the bone's own x and y axes; 1 when absent. */
  readonly scaleX?: number;
  readonly scaleY?: number;
  /** Radians the x axis leans on top of `rotation`; 0 when absent. */
  readonly shearX?: number;
  /** Px from the bone's origin to its tip, 0 or more. */
  readonly length: number;
  /** 'normal' when absent. */
  readonly inherit?: Inherit;
}

/**
 * A drawing slot on a bone. The slots array is the setup draw order, first
 * drawn first (furthest back).
 */
export interface SlotDef {
  readonly name: string;
  readonly bone: string;
  /** The setup attachment's name, looked up under this slot in the skins. */
  readonly attachment: string | null;
  /** Tint and alpha as 0xRRGGBBAA; 0xffffffff when absent. */
  readonly rgba?: number;
  /** 'normal' when absent. */
  readonly blend?: Blend;
}

/**
 * An image drawn on a slot's bone. Its `pivot` (fractions of w and h, as
 * a sprite anchor) sits at (x, y) in the bone's axes, turned by `rotation`.
 */
export interface RegionAttachment {
  readonly type: 'region';
  readonly frame: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly w: number;
  readonly h: number;
  readonly pivot: readonly [number, number];
}

/**
 * A limb cut from one image: the strip from `from` to `to` (px in the
 * frame), `w` px wide, laid along the bone from its origin to its tip.
 */
export interface SlicedAttachment {
  readonly type: 'sliced';
  readonly frame: string;
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  readonly w: number;
}

/** A named spot on a bone, in its axes, for effects to start from. */
export interface PointAttachment {
  readonly type: 'point';
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
}

/** A collision outline as flat x, y pairs in the bone's axes, px. */
export interface HullAttachment {
  readonly type: 'hull';
  readonly points: readonly number[];
}

/** What a slot can show, by its `type`. */
export type Attachment =
  | RegionAttachment
  | SlicedAttachment
  | PointAttachment
  | HullAttachment;

/**
 * How a key eases into the next one: hold its value ('stepped'), a straight
 * line ('linear', when absent), or a cubic bezier [cx1, cy1, cx2, cy2] over
 * the unit square, as Spine and CSS write it.
 */
export type Curve =
  | 'stepped'
  | 'linear'
  | readonly [number, number, number, number];

/** One key of a timeline: value `v` at `t` seconds into the clip. */
export interface Key<V> {
  readonly t: number;
  readonly v: V;
  readonly curve?: Curve;
}

/** The bone channels a timeline can drive, as Pose.local holds them. */
export type BoneChannel = 'rotate' | 'x' | 'y' | 'scaleX' | 'scaleY' | 'shearX';

/**
 * Keys that drive one channel, as in Spine: rotate, x, y and shearX keys add
 * to the bone's setup value and scaleX and scaleY keys multiply it; rgba keys
 * are 0xRRGGBBAA; attachment keys name an attachment of the slot (null hides
 * it); drawOrder keys list every slot name once (null restores the setup
 * order). Before its first key a timeline holds that key's value, after its
 * last key the last one's; attachment and drawOrder keys always step.
 */
export type Timeline =
  | {
      readonly kind: BoneChannel;
      readonly bone: string;
      readonly keys: readonly Key<number>[];
    }
  | {
      readonly kind: 'rgba';
      readonly slot: string;
      readonly keys: readonly Key<number>[];
    }
  | {
      readonly kind: 'attachment';
      readonly slot: string;
      readonly keys: readonly Key<string | null>[];
    }
  | {
      readonly kind: 'drawOrder';
      readonly keys: readonly Key<readonly string[] | null>[];
    };

/** A named moment in a clip, raised once each time playback passes it. */
export interface ClipEvent {
  readonly t: number;
  readonly name: string;
}

/** An animation: timelines over `duration` seconds, plus its events. */
export interface ClipDef {
  readonly duration: number;
  readonly timelines: readonly Timeline[];
  /** In time order. */
  readonly events?: readonly ClipEvent[];
}

/**
 * Aims one bone, or a parent and child pair, at a target bone, which
 * solveIk moves to the point it is given. Every bone of the chain inherits
 * 'normal'. `bend` picks which way a pair folds: 1 turns the second bone
 * clockwise from the first in their parent's axes (y down), -1
 * counterclockwise. `mix` (0 to 1) blends the solve over the pose; a
 * solve's own mix multiplies it.
 */
export interface IkDef {
  readonly name: string;
  readonly bones: readonly [string] | readonly [string, string];
  readonly target: string;
  readonly bend: 1 | -1;
  readonly mix: number;
}

/**
 * A place on a bone where the game hangs things (hats, sparks, a rider):
 * (x, y) px in the bone's axes, turned `rotation` radians from them.
 * solveSocket reads where it is in a solved pose.
 */
export interface SocketDef {
  readonly bone: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
}

/**
 * How a bone becomes a rigid body for ragdolls: a box or capsule around the
 * bone, or the hull attachment `hull` names. `limits` bound the joint to
 * its parent, radians [min, max]; `density` is relative, above 0.
 */
export interface PhysicsDef {
  readonly shape: 'box' | 'capsule' | 'hull';
  readonly hull?: string;
  readonly limits?: readonly [number, number];
  readonly density?: number;
}

/**
 * A whole rig: bones, slots, skins (skin → slot → attachment name →
 * attachment), clips by name, and the optional IK constraints, sockets and
 * physics bodies (keyed by socket name and by bone name).
 */
export interface RigDef {
  readonly id: RigId;
  readonly bones: readonly BoneDef[];
  readonly slots: readonly SlotDef[];
  readonly skins: Readonly<
    Record<
      string,
      Readonly<Record<string, Readonly<Record<string, Attachment>>>>
    >
  >;
  readonly clips: Readonly<Record<string, ClipDef>>;
  readonly ik?: readonly IkDef[];
  readonly sockets?: Readonly<Record<string, SocketDef>>;
  readonly physics?: Readonly<Record<string, PhysicsDef>>;
}
