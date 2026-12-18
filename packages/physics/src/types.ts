/**
 * The shapes @kiln/physics works in. Units are px, seconds, radians and kg,
 * with y pointing down as on screen; the world converts to Rapier's metres
 * with its unitsPerMetre. Rapier stores f32, so a value read back carries
 * f32 precision.
 */

/** A body of one PhysicsWorld; unique in that world and never reused. */
export type BodyId = number & { readonly __body: unique symbol };

/** A joint of one PhysicsWorld; unique in that world and never reused. */
export type JointId = number & { readonly __joint: unique symbol };

/**
 * A body's one collider, centred on the body, in px. box: w by h. capsule:
 * radius r, h long from cap to cap along the body's y axis (h at least 2r).
 * hull: the convex hull of points written x0, y0, x1, y1, ..., at least
 * three of them off one line.
 */
export type BodyShape =
  | { readonly type: 'box'; readonly w: number; readonly h: number }
  | { readonly type: 'capsule'; readonly r: number; readonly h: number }
  | { readonly type: 'hull'; readonly points: readonly number[] };

/** What PhysicsWorld.spawn creates; L is the world's layer names. */
export interface BodyDesc<L extends string = string> {
  /**
   * dynamic: moved by gravity, contacts, joints and impulses. kinematic:
   * keeps its spawn velocity and pushes dynamic bodies; nothing moves it.
   * fixed: never moves, so it takes no vx, vy or spin.
   */
  readonly kind: 'dynamic' | 'kinematic' | 'fixed';
  /** Centre, px. */
  readonly x: number;
  /** Centre, px, y down. */
  readonly y: number;
  /** Radians, clockwise on screen. */
  readonly angle: number;
  /** Velocity at spawn, px/s; 0 when absent, and 0 for a fixed body. */
  readonly vx?: number;
  /** Velocity at spawn, px/s; 0 when absent, and 0 for a fixed body. */
  readonly vy?: number;
  /** Angular velocity at spawn, rad/s; 0 when absent, and 0 for a fixed body. */
  readonly spin?: number;
  /** One of the world's layers. */
  readonly layer: L;
  /** kg per square metre, a metre being unitsPerMetre px; 1 when absent. */
  readonly density?: number;
  readonly shape: BodyShape;
}

/** What PhysicsWorld.joint creates between two live bodies of one world. */
export interface JointDesc {
  readonly a: BodyId;
  readonly b: BodyId;
  /**
   * revolute: pinned at the anchors and free to turn, within limits when
   * given. fixed: welded at the anchors at the angle between them now.
   * The two bodies of a joint never collide with each other.
   */
  readonly kind: 'revolute' | 'fixed';
  /** The pin in a's frame, px. */
  readonly anchorA: readonly [number, number];
  /** The pin in b's frame, px. */
  readonly anchorB: readonly [number, number];
  /** Revolute only: the range of b's angle minus a's, radians, min first. */
  readonly limits?: readonly [number, number];
}

/** How PhysicsLoader.world sets up one world; L is its layer names. */
export interface WorldOptions<L extends string> {
  /** Steps per second; step() advances exactly 1 / hz s. */
  readonly hz: number;
  /** px/s², y down. */
  readonly gravity: readonly [number, number];
  /**
   * px per metre. Rapier tunes its tolerances for bodies about a metre
   * across, so pick about the size of a typical body.
   */
  readonly unitsPerMetre: number;
  /**
   * At most MAX_LAYERS names, each with the layers it collides with; two
   * layers collide when either one lists the other. A name may list itself.
   */
  readonly layers: Readonly<Record<L, readonly L[]>>;
  /**
   * The most bodies alive at once (bodyBudget gives the per-device number);
   * spawn throws past it, so despawn the oldest debris first.
   */
  readonly maxBodies: number;
}

/** Numbers per body that PhysicsWorld.read writes: id x y angle vx vy w. */
export const BODY_STRIDE = 7;

/**
 * One Rapier world stepped at a fixed rate. Equal calls in equal order give
 * equal hashes in every Node process; the deterministic Rapier build is meant
 * to extend that to browser engines, which no test checks yet. Reads change
 * nothing.
 */
export interface PhysicsWorld<L extends string = string> {
  /** Adds a body; throws a RangeError for a bad desc or a full world. */
  spawn(d: BodyDesc<L>): BodyId;
  /**
   * Marks a body for removal: it leaves read() and stops counting toward
   * maxBodies at once, and the next step() removes it, and its joints,
   * before simulating. contacts() still lists the last step's pairs.
   * Despawning it again before that step does nothing.
   */
  despawn(id: BodyId): void;
  /** Joins two live bodies; throws a RangeError for a bad desc. */
  joint(d: JointDesc): JointId;
  /**
   * Drives a revolute joint toward b's angle minus a's = targetRad, as a
   * spring of stiffness k (1/s²) and damping d (1/s) on the acceleration,
   * capped at maxForce; k = 0 with d > 0 brakes it. Lasts until changed.
   */
  motor(
    j: JointId,
    targetRad: number,
    k: number,
    d: number,
    maxForce: number,
  ): void;
  /** Adds momentum (kg·px/s) and spin (kg·px²/s) to a body, waking it. */
  impulse(id: BodyId, x: number, y: number, spin?: number): void;
  /** Puts a body to sleep until something touches or drives it. */
  sleep(id: BodyId): void;
  /** Removes despawned bodies, then advances 1 / hz s. */
  step(): void;
  /**
   * Writes each live body, in spawn order, as BODY_STRIDE numbers: id,
   * x, y (px), angle (radians, -π to π), vx, vy (px/s), w (rad/s). Writes
   * as many as out holds and returns how many it wrote.
   */
  read(out: Float64Array): number;
  /**
   * Calls fn for each pair that started touching in the last step, with
   * how fast they closed just before it, px/s.
   */
  contacts(fn: (a: BodyId, b: BodyId, speed: number) => void): void;
  /** FNV-1a of the world's Rapier snapshot, 8 hex digits. */
  hash(): string;
  /** Frees the world's WebAssembly memory; it can do nothing after. */
  free(): void;
}

/** What loadPhysics resolves to: the factory of worlds. */
export interface PhysicsLoader {
  /** Starts one optional contact warmup per engine. Returns its cancellation, or null if none started. */
  warmContacts(): (() => void) | null;
  /** A new world; throws a RangeError naming the first bad option. */
  world<L extends string>(o: WorldOptions<L>): PhysicsWorld<L>;
}
