/**
 * The gore's physics world, for presentation only: the sim never sees it.
 * GoreWorld steps every STEP_TICKS sim ticks over a ground under the
 * hooves, its bodies capped per device; each killed attacker tumbles in it
 * as one flung box. PonyRagdoll is the dead pony: PonyView's rig as a
 * @kiln/rig-physics#Ragdoll of the hull bodies games/fury/src/view/deaths.ts
 * gives it, launched from the pose PonyView drew last, moving as the
 * pony's moves did over the last physics step
 * (games/fury/src/view/pony/moves.ts#poseTrail), knocked on by the killing
 * blow. Its motors hold the death
 * pose for a moment and let go until it is limp; a death gag tears limbs
 * off and the stumps bleed.
 */

import { type Container, MeshSimple, Sprite, type Texture } from 'pixi.js';
import {
  createScope,
  type Scope,
} from '../../../../../packages/core/src/index';
import * as physics from '../../../../../packages/physics/src/index';
import * as rigs from '../../../../../packages/rig/src/index';
import {
  Ragdoll,
  type RagdollSpec,
} from '../../../../../packages/rig-physics/src/index';
import { RigView } from '../../../../../packages/rig-pixi/src/index';
import { STEP } from '../../sim/tuning';
import { poseTrail, STEP_TICKS } from './moves';

/** The gore world's layers: the ground, the pony's limbs, and the bodies of the slain. */
export type GoreLayer = 'ground' | 'pony' | 'debris';

/** Px to Rapier's metre in the gore's world: about a limb's length, as its tolerances want. */
export const GORE_PX_PER_METRE = 80;
/** Px below the hooves' line where the ground's surface is, inside the stained strip. */
const GROUND_DEPTH = 6;
/** Physics steps the motors take to let go of the death pose. */
const LIMP_STEPS = 36;
/** Physics steps a stump bleeds for, on every other one, once its limb is torn off. */
const BLEED_STEPS = 45;
/** Rad/s a torn-off limb spins at. */
const LIMB_SPIN = 14;
/** A full turn, radians. */
const TURN = 2 * Math.PI;

const SPEC: RagdollSpec<GoreLayer> = {
  layer: 'pony',
  thickness: 12,
  motor: { k: 1000, d: 200, maxForce: 1e6 },
};

/**
 * A body flung into a GoreWorld: held `hold` steps where it was hit, then
 * tumbling, until it is frozen (its body despawned) to make room for
 * another. `at` is its x, y and angle at the last two steps, the angle
 * unwound so the two never part by more than half a turn.
 */
export interface Flung {
  readonly desc: physics.BodyDesc<GoreLayer>;
  hold: number;
  state: 'held' | 'tumbling' | 'frozen';
  /** Consecutive physics steps with no visible roll or slide. */
  still: number;
  body: physics.BodyId | null;
  readonly at: Float64Array;
}

/** A box `w` by `h` px thrown from (x, y) at vx, vy px/s, spinning at `spin` rad/s. */
export interface Throw {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly vx: number;
  readonly vy: number;
  readonly spin: number;
}

/** Where a stump bleeds, world px, and which way it faces: -1 or 1. */
export type Bleed = (x: number, y: number, side: number) => void;

/**
 * The gore's physics world: a ground under the hooves, stepped once every
 * STEP_TICKS sim ticks, holding at most `maxBodies` bodies (the ground and
 * the dead pony's among them); room for more freezes the oldest flung
 * bodies first.
 */
export class GoreWorld {
  /** The dead pony, once the pony has died in this world. */
  doll: PonyRagdoll | null = null;
  private readonly world: physics.PhysicsWorld<GoreLayer>;
  private readonly maxBodies: number;
  private readonly bleed: Bleed;
  private readonly read: Float64Array;
  private readonly flung: Flung[] = [];
  private ticks = 0;

  /** A world of `loader`'s pulled down by `gravity` px/s², whose stumps bleed through `bleed`. */
  constructor(
    loader: physics.PhysicsLoader,
    gravity: number,
    maxBodies: number,
    bleed: Bleed,
  ) {
    this.maxBodies = maxBodies;
    this.bleed = bleed;
    this.read = new Float64Array(maxBodies * physics.BODY_STRIDE);
    this.world = loader.world<GoreLayer>({
      hz: 1 / (STEP_TICKS * STEP),
      gravity: [0, gravity],
      unitsPerMetre: GORE_PX_PER_METRE,
      layers: {
        ground: ['pony', 'debris'],
        pony: ['debris'],
        debris: ['debris'],
      },
      maxBodies,
    });
    const ground = { type: 'box', w: 8000, h: 400 } satisfies physics.BodyShape;
    const y = GROUND_DEPTH + 200;
    this.world.spawn({
      kind: 'fixed',
      x: 0,
      y,
      angle: 0,
      layer: 'ground',
      shape: ground,
    });
  }

  /** Runs the steps due once `ticks` more sim ticks have passed, then draws the dead pony between the last two. */
  advance(ticks: number): void {
    for (
      this.ticks += ticks;
      this.ticks >= STEP_TICKS;
      this.ticks -= STEP_TICKS
    )
      this.step();
    this.doll?.draw(this.alpha);
  }

  /** How far the sim is from the last step to the next, 0..1: where to draw bodies between them. */
  get alpha(): number {
    return this.ticks / STEP_TICKS;
  }

  /** True once there is room for `n` more bodies, the oldest flung ones frozen to make it. */
  room(n: number): boolean {
    const fits = () => this.world.read(this.read) + n <= this.maxBodies;
    for (const f of this.flung) if (f.body !== null && !fits()) this.freeze(f);
    return fits();
  }

  /** Throws a box of `t` into the world after `hold` steps. */
  fling(t: Throw, hold: number): Flung {
    const { x, y, w, h, vx, vy, spin } = t;
    const f: Flung = {
      desc: {
        kind: 'dynamic',
        x,
        y,
        angle: 0,
        vx,
        vy,
        spin,
        layer: 'debris',
        shape: { type: 'box', w, h },
      },
      hold,
      state: 'held',
      still: 0,
      body: null,
      at: Float64Array.of(x, y, 0, x, y, 0),
    };
    this.flung.push(f);
    return f;
  }

  /** Takes a flung body out of the world for good. */
  drop(f: Flung): void {
    this.freeze(f);
    this.flung.splice(this.flung.indexOf(f), 1);
  }

  /** Turns `pony` into the world's dead pony in place of any before it; check room for its bodies first. */
  ragdoll(pony: DyingPony, knock: readonly [number, number]): PonyRagdoll {
    this.doll?.free();
    this.doll = new PonyRagdoll(this.world, pony, knock);
    return this.doll;
  }

  /** Frees the dead pony and the world's memory; nothing works after. */
  free(): void {
    this.doll?.free();
    this.doll = null;
    this.world.free();
  }

  /** One step: held bodies whose hold is over let go, the dead pony moves, and each tumbling body's place is kept. */
  private step(): void {
    for (const f of this.flung) this.release(f);
    this.doll?.beforeStep();
    this.world.step();
    this.doll?.afterStep(this.bleed);
    const n = this.world.read(this.read) * physics.BODY_STRIDE;
    for (let o = 0; o < n; o += physics.BODY_STRIDE) {
      const f = this.flung.find((one) => one.body === this.read[o]);
      if (f !== undefined) this.keep(f, o);
    }
  }

  /** Counts down `f`'s hold and, once it is over, spawns its body, or freezes it if there is no room. */
  private release(f: Flung): void {
    f.hold -= 1;
    if (f.state !== 'held' || f.hold > 0) return;
    f.state = this.room(1) ? 'tumbling' : 'frozen';
    if (f.state === 'tumbling') f.body = this.world.spawn(f.desc);
  }

  /** Despawns `f`'s body, if it has one, leaving it where it was. */
  private freeze(f: Flung): void {
    if (f.body !== null) this.world.despawn(f.body);
    f.body = null;
    f.state = 'frozen';
  }

  /** Moves the last place in `at` back and keeps the read at `o` as the new one. */
  private keep(body: Flung, o: number): void {
    const at = body.at;
    at.copyWithin(0, 3, 6);
    at[3] = this.read[o + 1] ?? 0;
    at[4] = this.read[o + 2] ?? 0;
    const turn = (this.read[o + 3] ?? 0) - (at[2] ?? 0);
    at[5] = (at[2] ?? 0) + turn - TURN * Math.round(turn / TURN);
    const dx = at[3] - (at[0] ?? 0);
    const dy = at[4] - (at[1] ?? 0);
    const roll = at[5] - (at[2] ?? 0);
    body.still =
      dx * dx + dy * dy < 0.81 && Math.abs(roll) < 0.04 ? body.still + 1 : 0;
  }
}

/** A rig of hull bodies on PonyView's bones, and the kg and spin lever (inertia over mass, px²) of each. */
export interface PonyBody {
  readonly rig: rigs.Rig;
  heft(bone: string): { kg: number; lever: number };
}

/**
 * What a PonyRagdoll is made from: PonyView's rig, the pose it draws and
 * the affine that places it (its view's place and facing), and the bodies
 * to make it of; and what draws it: a RigView of that rig, the pose whose
 * attachments, tints and order that view shows, and the scope that owns it.
 */
export interface DyingPony {
  readonly rig: rigs.Rig;
  readonly pose: rigs.Pose;
  readonly root: rigs.Affine;
  readonly body: PonyBody;
  readonly view: RigView;
  readonly look: rigs.Pose;
  readonly scope: Scope;
}

/** Keeps in `worn` the texture each region of `skin` draws in `slot`, a slot of PonyView's RigView. */
function wear(
  worn: Map<string, Texture>,
  slot: Container,
  rig: rigs.Rig,
  skin: rigs.Skin,
) {
  const s = rig.slotIndex.get(slot.label);
  if (s === undefined) return;
  for (const shown of slot.children) {
    const k = rig.attachmentIndex.get(shown.label) ?? -1;
    const a = skin.attachments[s * rig.attachments.length + k];
    const drawn = shown instanceof Sprite || shown instanceof MeshSimple;
    if (k >= 0 && a?.type === 'region' && drawn)
      worn.set(a.frame, shown.texture);
  }
}

/** Refuses a frame the pony never wore. */
function unworn(frame: string): never {
  throw new RangeError(
    `[AGENT FIX]: the dead pony found no texture the pony wore for '${frame}'; @kiln/rig-pixi#RigView labels its slots and attachments by name, and wear in games/fury/src/view/pony/ragdoll.ts reads them.`,
  );
}

/** The label of the dead pony's drawing and of the scope that owns it. */
export const DEAD_PONY = 'dead-pony';

/**
 * The dead pony's drawing, labelled DEAD_PONY, for the caller to set where
 * the pony stood: a RigView of PonyView's rig in `skin`, made of the very
 * textures `worn` (PonyView's own RigView's view) built for it, baked coat
 * and all, owned by a scope of its own; and a pose that shows what `pose`
 * shows, with the skull for a face.
 */
export function dressDead(
  worn: Container,
  rig: rigs.Rig,
  pose: rigs.Pose,
  skin: rigs.Skin,
) {
  const textures = new Map<string, Texture>();
  for (const slot of worn.children) wear(textures, slot, rig, skin);
  const scope = createScope(DEAD_PONY);
  const view = new RigView(
    rig,
    (frame) => textures.get(frame) ?? unworn(frame),
    scope,
  );
  view.skin(skin);
  view.view.label = DEAD_PONY;
  const look = rigs.createPose(rig);
  look.attachment.set(pose.attachment);
  look.rgba.set(pose.rgba);
  look.order.set(pose.order);
  look.orderChanged = true;
  const head = rig.slotIndex.get('head');
  const skull = rig.attachmentIndex.get('face:skull');
  if (head !== undefined && skull !== undefined) look.attachment[head] = skull;
  return { view, look, scope };
}

/** A limb torn off: its bone, and the steps it has bled for. */
interface Cut {
  readonly bone: number;
  age: number;
}

/**
 * The dead pony, a Ragdoll of PonyView's rig in a GoreWorld. Each step:
 * beforeStep eases the motors to limp and runs what a death gag planned,
 * the world steps, afterStep reads the bodies and bleeds the stumps. draw
 * shows the bodies between the last two reads.
 */
export class PonyRagdoll {
  private readonly world: physics.PhysicsWorld<GoreLayer>;
  private readonly pony: DyingPony;
  private readonly doll: Ragdoll<GoreLayer>;
  /** The death pose the motors hold, then the last two reads. */
  private readonly target: rigs.Pose;
  private readonly before: rigs.Pose;
  private readonly after: rigs.Pose;
  private readonly weight: Float64Array;
  private readonly cuts: Cut[] = [];
  private readonly planned: { step: number; act: () => void }[] = [];
  private steps = 0;

  /** Turns `pony` into its ragdoll in `world`, moving as it last moved plus `knock` (px/s), the killing blow. */
  constructor(
    world: physics.PhysicsWorld<GoreLayer>,
    pony: DyingPony,
    knock: readonly [number, number],
  ) {
    const { rig, pose, root, body } = pony;
    this.world = world;
    this.pony = pony;
    const [now, prev] = [rigs.createPose(rig), rigs.createPose(rig)];
    this.target = now;
    const trail = poseTrail(pose);
    if (trail === null)
      throw new RangeError(
        '[AGENT FIX]: a PonyRagdoll launches from the pose PonyMoves samples into; pass PonyView.pose.',
      );
    const dtS = trail.launch(rig, pose, root, now, prev, knock);
    this.doll = Ragdoll.fromPose(world, body.rig, now, prev, dtS, SPEC);
    this.weight = new Float64Array(rig.bones.length);
    this.before = rigs.createPose(rig);
    this.after = rigs.createPose(rig);
    this.doll.readInto(this.after);
    this.before.world.set(this.after.world);
    this.draw(0);
  }

  /** Runs `act` just before the `step`-th step from the death (1 is the first). */
  later(step: number, act: () => void): void {
    this.planned.push({ step, act });
  }

  /** Eases the motors toward limp, then runs what is due this step. Before the world steps. */
  beforeStep(): void {
    this.steps += 1;
    this.weight.fill(Math.max(0, 1 - this.steps / LIMP_STEPS));
    this.doll.drive(this.target, this.weight);
    for (const plan of this.planned) if (plan.step === this.steps) plan.act();
  }

  /** Reads where the bodies went and bleeds each fresh stump through `bleed`. After the world steps. */
  afterStep(bleed: Bleed): void {
    this.before.world.set(this.after.world);
    this.doll.readInto(this.after);
    for (const cut of this.cuts) {
      cut.age += 1;
      if (cut.age <= BLEED_STEPS && cut.age % 2 === 1) this.bleed(cut, bleed);
    }
  }

  /** Draws the bodies `alpha` (0..1) of the way from the last read but one to the last. */
  draw(alpha: number): void {
    const [from, to, world] = [
      this.before.world,
      this.after.world,
      this.pony.look.world,
    ];
    for (let i = 0; i < world.length; i += 1) {
      const a = from[i] ?? 0;
      world[i] = a + ((to[i] ?? 0) - a) * alpha;
    }
    this.pony.view.apply(this.pony.look);
  }

  /** Where the torso is, world px, as last drawn: where a gag aims its grave or its reaper. */
  get at(): [number, number] {
    return this.origin(this.bodyBone());
  }

  /** Shoves the torso by `vx`, `vy` px/s: a grave or a diva landing on it. */
  push(vx: number, vy: number): void {
    const { kg } = this.pony.body.heft('body');
    this.world.impulse(this.doll.detach('body'), kg * vx, kg * vy);
  }

  /**
   * Tears limb `bone` off (head, tail or a leg), flung `speed` px/s away
   * from the torso and `rise` px/s up, spinning, and sets the stump and
   * the torn end bleeding; a limb already off is left alone.
   */
  cut(bone: string, speed: number, rise: number): void {
    const index = this.pony.rig.boneIndex.get(bone) ?? -1;
    if (index < 1 || this.cuts.some((cut) => cut.bone === index)) return;
    const [x, y] = this.origin(index);
    const [bx, by] = this.origin(this.bodyBone());
    const reach = Math.max(
      1,
      Math.sqrt((x - bx) * (x - bx) + (y - by) * (y - by)),
    );
    const { kg, lever } = this.pony.body.heft(bone);
    const spin = (x < bx ? -1 : 1) * LIMB_SPIN * kg * lever;
    const vx = (speed * (x - bx)) / reach;
    const vy = (speed * (y - by)) / reach - rise;
    this.world.impulse(this.doll.detach(bone), kg * vx, kg * vy, spin);
    this.cuts.push({ bone: index, age: 0 });
  }

  /** Despawns every body and frees the view; once. */
  free(): void {
    this.doll.free();
    this.pony.scope.dispose();
  }

  /** The index of bone 'body', which every limb hangs from. */
  private bodyBone() {
    return this.pony.rig.boneIndex.get('body') ?? 0;
  }

  /** Where bone `bone` starts in the last read, world px. */
  private origin(bone: number): [number, number] {
    const o = bone * rigs.POSE_STRIDE;
    return [this.after.world[o + 4] ?? 0, this.after.world[o + 5] ?? 0];
  }

  /** Bleeds from the stump on the torso, where `cut`'s bone hung, and from the torn end. */
  private bleed(cut: Cut, bleed: Bleed): void {
    const [a = 1, b = 0, c = 0, d = 1, tx = 0, ty = 0] =
      this.after.world.subarray(this.bodyBone() * rigs.POSE_STRIDE);
    const o = cut.bone * rigs.POSE_STRIDE;
    const [hx = 0, hy = 0] = this.pony.rig.setup.subarray(o, o + 2);
    const x = a * hx + c * hy + tx;
    const side = x < tx ? -1 : 1;
    bleed(x, b * hx + d * hy + ty, side);
    bleed(...this.origin(cut.bone), -side);
  }
}
