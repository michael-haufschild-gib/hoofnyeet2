/**
 * The Rapier side of @kiln/physics. Only loadPhysics imports this module,
 * dynamically, so Rapier stays out of every chunk that does not ask for it.
 */

import * as rapier from '@dimforge/rapier2d-deterministic-compat';
import {
  EventQueue,
  init,
  MotorModel,
  reserveMemory,
  RevoluteImpulseJoint,
  World,
  type RigidBody,
  type Vector,
} from '@dimforge/rapier2d-deterministic-compat';
import { colliderDesc, jointData, rigidBodyDesc } from './bodies.ts';
import { checkOptions, layerGroups } from './options.ts';
import {
  BODY_STRIDE,
  type BodyDesc,
  type BodyId,
  type JointDesc,
  type JointId,
  type PhysicsLoader,
  type PhysicsWorld,
  type WorldOptions,
} from './types.ts';

/**
 * Linear memory grown once at load: a busy 64-body world uses about half a
 * mebibyte, and growing it mid-run stalls a frame and can fail on phones.
 */
const RESERVE_BYTES = 4 << 20;

/** One body and what the world keeps about it between steps. */
interface Slot {
  readonly id: BodyId;
  readonly body: RigidBody;
  readonly collider: number;
  readonly moves: boolean;
  /** Velocity before the last step, m/s, for contact speeds. */
  vx: number;
  vy: number;
  /** Despawned; the next step removes it. */
  gone: boolean;
}

/** One joint; motor is the joint itself when it can take one. */
interface Link {
  readonly a: Slot;
  readonly b: Slot;
  readonly motor: RevoluteImpulseJoint | null;
}

/** The ids are counters from 1, so every one is a valid BodyId. */
function isBodyId(n: number): n is BodyId {
  return Number.isInteger(n) && n > 0;
}

/** The ids are counters from 1, so every one is a valid JointId. */
function isJointId(n: number): n is JointId {
  return Number.isInteger(n) && n > 0;
}

/** A misuse of a world, worded for whoever wrote the call. */
function misuse(problem: string): RangeError {
  return new RangeError(`[AGENT FIX]: @kiln/physics: ${problem}.`);
}

/** FNV-1a 32 of bytes, as 8 hex digits. */
function fnv1a(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1)
    hash = Math.imul(hash ^ (bytes[i] ?? 0), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** A PhysicsWorld on one Rapier World and its event queue. */
class RapierWorld<L extends string> implements PhysicsWorld<L> {
  private readonly world: World;
  private readonly queue: EventQueue;
  private readonly unit: number;
  private readonly groups: ReadonlyMap<string, number>;
  private readonly maxBodies: number;
  private readonly slots: Slot[] = [];
  private readonly byId = new Map<number, Slot>();
  private readonly byCollider = new Map<number, Slot>();
  private readonly links = new Map<number, Link>();
  private readonly scratch: Vector = { x: 0, y: 0 };
  private readonly contactA: Slot[] = [];
  private readonly contactB: Slot[] = [];
  private readonly contactSpeed: number[] = [];
  private contactCount = 0;
  private live = 0;
  private gone = 0;
  private lastBody = 0;
  private lastJoint = 0;
  private freed = false;

  constructor(o: WorldOptions<L>) {
    checkOptions(o);
    this.groups = layerGroups(o.layers);
    this.unit = o.unitsPerMetre;
    this.maxBodies = o.maxBodies;
    this.world = new World({
      x: o.gravity[0] / o.unitsPerMetre,
      y: o.gravity[1] / o.unitsPerMetre,
    });
    this.world.timestep = 1 / o.hz;
    this.queue = new EventQueue(true);
  }

  spawn(d: BodyDesc<L>): BodyId {
    this.alive();
    if (this.live >= this.maxBodies)
      throw misuse(
        `the world holds maxBodies (${this.maxBodies}) live bodies; despawn one, such as the oldest debris, before spawning another`,
      );
    const groups = this.groups.get(d.layer);
    if (groups === undefined)
      throw misuse(`${d.layer} is not one of this world's layers`);
    const bodyDesc = rigidBodyDesc(d, this.unit);
    const shape = colliderDesc(d, this.unit, groups);
    const id = this.lastBody + 1;
    if (!isBodyId(id)) throw misuse(`body id ${id} is out of range`);
    const body = this.world.createRigidBody(bodyDesc);
    const collider = this.world.createCollider(shape, body).handle;
    const slot: Slot = {
      id,
      body,
      collider,
      moves: d.kind !== 'fixed',
      vx: (d.vx ?? 0) / this.unit,
      vy: (d.vy ?? 0) / this.unit,
      gone: false,
    };
    this.lastBody = id;
    this.slots.push(slot);
    this.byId.set(id, slot);
    this.byCollider.set(collider, slot);
    this.live += 1;
    return id;
  }

  despawn(id: BodyId): void {
    const slot = this.slot(id);
    if (slot.gone) return;
    slot.gone = true;
    this.live -= 1;
    this.gone += 1;
  }

  joint(d: JointDesc): JointId {
    const a = this.present(d.a);
    const b = this.present(d.b);
    if (a === b)
      throw misuse(`a joint needs two bodies, not body ${a.id} twice`);
    const data = jointData(d, a.body, b.body, this.unit);
    const id = this.lastJoint + 1;
    if (!isJointId(id)) throw misuse(`joint id ${id} is out of range`);
    const joint = this.world.createImpulseJoint(data, a.body, b.body, true);
    joint.setContactsEnabled(false);
    const motor = joint instanceof RevoluteImpulseJoint ? joint : null;
    if (motor !== null && d.limits !== undefined)
      motor.setLimits(d.limits[0], d.limits[1]);
    this.lastJoint = id;
    this.links.set(id, { a, b, motor });
    return id;
  }

  /** @hot */
  motor(
    j: JointId,
    targetRad: number,
    k: number,
    d: number,
    maxForce: number,
  ): void {
    const link = this.links.get(j);
    if (link === undefined) throw this.unknown('joint', j);
    const motor = link.motor;
    if (motor === null) throw this.fixedJoint(j);
    motor.configureMotorModel(MotorModel.AccelerationBased);
    motor.configureMotorPosition(targetRad, k, d);
    motor.setMotorMaxForce(maxForce);
    link.a.body.wakeUp();
    link.b.body.wakeUp();
  }

  /** @hot */
  impulse(id: BodyId, x: number, y: number, spin = 0): void {
    const body = this.slot(id).body;
    const scratch = this.scratch;
    scratch.x = x / this.unit;
    scratch.y = y / this.unit;
    body.applyImpulse(scratch, true);
    if (spin !== 0)
      body.applyTorqueImpulse(spin / (this.unit * this.unit), true);
  }

  sleep(id: BodyId): void {
    this.slot(id).body.sleep();
  }

  /** @hot */
  step(): void {
    this.alive();
    if (this.gone > 0) this.removeGone();
    this.recordVelocities();
    this.world.step(this.queue);
    this.contactCount = 0;
    this.queue.drainCollisionEvents(this.onCollision);
  }

  /** @hot */
  read(out: Float64Array): number {
    this.alive();
    const scratch = this.scratch;
    const unit = this.unit;
    const room = Math.floor(out.length / BODY_STRIDE);
    let n = 0;
    for (let i = 0; i < this.slots.length && n < room; i += 1) {
      const slot = this.slots[i];
      if (slot === undefined || slot.gone) continue;
      const at = n * BODY_STRIDE;
      slot.body.translation(scratch);
      out[at] = slot.id;
      out[at + 1] = scratch.x * unit;
      out[at + 2] = scratch.y * unit;
      out[at + 3] = slot.body.rotation();
      slot.body.linvel(scratch);
      out[at + 4] = scratch.x * unit;
      out[at + 5] = scratch.y * unit;
      out[at + 6] = slot.body.angvel();
      n += 1;
    }
    return n;
  }

  /** @hot */
  contacts(fn: (a: BodyId, b: BodyId, speed: number) => void): void {
    for (let i = 0; i < this.contactCount; i += 1) {
      const a = this.contactA[i];
      const b = this.contactB[i];
      const speed = this.contactSpeed[i];
      if (a !== undefined && b !== undefined && speed !== undefined)
        fn(a.id, b.id, speed);
    }
  }

  hash(): string {
    this.alive();
    return fnv1a(this.world.takeSnapshot());
  }

  free(): void {
    if (this.freed) return;
    this.freed = true;
    this.queue.free();
    this.world.free();
    this.slots.length = 0;
    this.byId.clear();
    this.byCollider.clear();
    this.links.clear();
    this.contactA.length = 0;
    this.contactB.length = 0;
    this.contactCount = 0;
  }

  /** Records a started contact with the pair's closing speed, px/s. */
  private readonly onCollision = (
    h1: number,
    h2: number,
    started: boolean,
  ): void => {
    const a = this.byCollider.get(h1);
    const b = this.byCollider.get(h2);
    if (!started || a === undefined || b === undefined) return;
    const n = this.contactCount;
    const dx = a.vx - b.vx;
    const dy = a.vy - b.vy;
    this.contactA[n] = a;
    this.contactB[n] = b;
    this.contactSpeed[n] = Math.sqrt(dx * dx + dy * dy) * this.unit;
    this.contactCount = n + 1;
  };

  /** @hot */
  private recordVelocities(): void {
    const scratch = this.scratch;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (slot === undefined || !slot.moves) continue;
      slot.body.linvel(scratch);
      slot.vx = scratch.x;
      slot.vy = scratch.y;
    }
  }

  /** Removes the despawned bodies, in spawn order, with their joints. */
  private removeGone(): void {
    for (const [id, link] of this.links)
      if (link.a.gone || link.b.gone) this.links.delete(id);
    let kept = 0;
    for (const slot of this.slots) {
      if (!slot.gone) {
        this.slots[kept] = slot;
        kept += 1;
        continue;
      }
      this.byId.delete(slot.id);
      this.byCollider.delete(slot.collider);
      this.world.removeRigidBody(slot.body);
    }
    this.slots.length = kept;
    this.gone = 0;
  }

  /** The slot of a body this world spawned and has not removed yet. */
  private slot(id: BodyId): Slot {
    const slot = this.byId.get(id);
    if (slot === undefined) throw this.unknown('body', id);
    return slot;
  }

  /** The slot of a body that is not despawned. */
  private present(id: BodyId): Slot {
    const slot = this.slot(id);
    if (slot.gone)
      throw misuse(`body ${id} is despawned; joints need live bodies`);
    return slot;
  }

  /** Throws once the world is freed. */
  private alive(): void {
    if (this.freed) throw misuse('this world was freed; load a new one');
  }

  /** The error for a motor on a fixed joint. */
  private fixedJoint(j: JointId): RangeError {
    return misuse(`joint ${j} is fixed; motors drive revolute joints`);
  }

  /** The error for an id this world does not hold. */
  private unknown(what: 'body' | 'joint', id: number): RangeError {
    if (this.freed) return misuse('this world was freed; load a new one');
    return misuse(
      `${what} ${id} is not in this world: never made here, or removed by a step after its despawn`,
    );
  }
}

// Only the browser build offers a worker. Short-lived, it needs no reserve.
const browser: typeof rapier & {
  bindRapierContacts?: (
    entry: ImportMeta,
    step: () => Promise<void>,
  ) => PhysicsLoader['warmContacts'];
} = rapier;

async function firstContact() {
  await init();
  const stage = new RapierWorld({
    hz: 60,
    gravity: [0, 1700],
    unitsPerMetre: 40,
    layers: { chip: ['chip'] },
    maxBodies: 2,
  });
  try {
    const box: BodyDesc<'chip'> = {
      kind: 'fixed',
      x: 0,
      y: 10,
      angle: 0,
      layer: 'chip',
      shape: { type: 'box', w: 10, h: 10 },
    };
    stage.spawn(box);
    const moving = stage.spawn({
      ...box,
      kind: 'dynamic',
      y: 0,
      vy: 25,
      spin: 1,
    });
    stage.step();
    stage.read(new Float64Array(2 * BODY_STRIDE));
    stage.despawn(moving);
    stage.step();
  } finally {
    stage.free();
  }
}

/** The world factory loadPhysics resolves to. */
const LOADER: PhysicsLoader = {
  warmContacts:
    browser.bindRapierContacts?.(import.meta, firstContact) ?? (() => null),
  world<L extends string>(o: WorldOptions<L>): PhysicsWorld<L> {
    return new RapierWorld(o);
  },
};

/**
 * Instantiates Rapier's WebAssembly, grows its memory once, and returns the
 * world factory. In a build, tooling/vite/wasm-asset.ts makes init fetch the
 * hashed .wasm with a deadline; in Node it decodes the inlined copy.
 */
export async function startRapier(): Promise<PhysicsLoader> {
  await init();
  reserveMemory(RESERVE_BYTES);
  return LOADER;
}
