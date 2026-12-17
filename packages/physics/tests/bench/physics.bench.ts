import {
  BODY_STRIDE,
  bodyBudget,
  type BodyId,
  type JointId,
  loadPhysics,
  type PhysicsWorld,
} from '../../src/index.ts';
import { scavenges } from '../../../testkit/src/index.ts';

/**
 * Allocation counts of @kiln/physics's hot calls on a desktop budget world
 * (64 bodies: a ground, a 10-bone ragdoll on 9 motors, 53 boxes of debris).
 * The adapter allocates nothing; what is left is Rapier's own bindings: a
 * vector for gravity each step and a typed-array view for every position or
 * velocity it copies out. Each case warms up, collects, then counts the
 * scavenges of its run against its budget. Run by `pnpm bench -- physics`
 * (node --expose-gc); exits 1 when a case is over budget.
 */

const STEPS = 10_000;
const WARM_UP = 2_000;

const physics = await loadPhysics();

/** The bench world, its ragdoll joints and its torso. */
interface Scene {
  readonly world: PhysicsWorld<'body' | 'ground'>;
  readonly joints: readonly JointId[];
  readonly torso: BodyId;
}

/** A desktop world at its body budget, everything awake and tangled. */
function scene(): Scene {
  const world = physics.world({
    hz: 60,
    gravity: [0, 400],
    unitsPerMetre: 40,
    layers: { body: ['body', 'ground'], ground: [] },
    maxBodies: bodyBudget('desktop', 0),
  });
  world.spawn({
    kind: 'fixed',
    x: 0,
    y: 300,
    angle: 0,
    layer: 'ground',
    shape: { type: 'box', w: 2000, h: 40 },
  });
  const bones: BodyId[] = [];
  for (let i = 0; i < 10; i += 1)
    bones.push(
      world.spawn({
        kind: 'dynamic',
        x: i * 24 - 120,
        y: -60,
        angle: 0,
        layer: 'body',
        shape: { type: 'capsule', r: 8, h: 32 },
      }),
    );
  const joints: JointId[] = [];
  for (let i = 1; i < bones.length; i += 1) {
    const a = bones[i - 1];
    const b = bones[i];
    if (a !== undefined && b !== undefined)
      joints.push(
        world.joint({
          a,
          b,
          kind: 'revolute',
          anchorA: [12, 0],
          anchorB: [-12, 0],
          limits: [-1.2, 1.2],
        }),
      );
  }
  for (let i = 0; i < 53; i += 1)
    world.spawn({
      kind: 'dynamic',
      x: (i % 11) * 44 - 240,
      y: -Math.floor(i / 11) * 44 - 140,
      angle: i * 0.3,
      layer: 'body',
      shape: { type: 'box', w: 30, h: 30 },
    });
  const torso = bones[0];
  if (torso === undefined) throw new Error('the ragdoll has no bones');
  return { world, joints, torso };
}

/** Counts contacts without keeping them. */
let touched = 0;
function onContact(): void {
  touched += 1;
}

/** A physics tick as a presenter runs it: drive the motors, step, read, drain contacts, kick now and then. */
function tickCase(): (steps: number) => void {
  const { world, joints, torso } = scene();
  const out = new Float64Array(64 * BODY_STRIDE);
  let tick = 0;
  return (steps) => {
    for (let s = 0; s < steps; s += 1) {
      tick += 1;
      for (let j = 0; j < joints.length; j += 1) {
        const joint = joints[j];
        if (joint !== undefined)
          world.motor(joint, ((tick + j * 7) % 90) / 90 - 0.5, 300, 30, 1e4);
      }
      if (tick % 120 === 0) world.impulse(torso, 0, -400, 20);
      world.step();
      if (world.read(out) !== 64) throw new Error('the world lost a body');
      world.contacts(onContact);
    }
  };
}

/** read() alone, on the same world, once per step's worth. */
function readCase(): (steps: number) => void {
  const { world } = scene();
  const out = new Float64Array(64 * BODY_STRIDE);
  for (let s = 0; s < 120; s += 1) world.step();
  return (steps) => {
    let sum = 0;
    for (let s = 0; s < steps; s += 1) sum += world.read(out);
    if (sum !== steps * 64) throw new Error('read lost a body');
  };
}

/** step() alone once the pile has settled: Rapier's per-step garbage with no reads. */
function stepCase(): (steps: number) => void {
  const { world } = scene();
  return (steps) => {
    for (let s = 0; s < steps; s += 1) world.step();
  };
}

/** One bench case: what it measures, its scavenge budget per STEPS, and its runner. */
interface Case {
  readonly name: string;
  readonly budget: number;
  readonly make: () => (steps: number) => void;
}

const CASES: readonly Case[] = [
  {
    name: 'tick: 9 motors, step, read 64 bodies, contacts',
    budget: 20,
    make: tickCase,
  },
  { name: 'read 64 bodies', budget: 12, make: readCase },
  { name: 'step 64 bodies at rest', budget: 2, make: stepCase },
];

/**
 * Warms a case up, starts it from a clean young generation (gc exists
 * under --expose-gc), counts its scavenges and prints the line; true when
 * it stays within budget.
 */
async function withinBudget({ name, budget, make }: Case): Promise<boolean> {
  const run = make();
  run(WARM_UP);
  gc?.();
  const from = performance.now();
  const count = await scavenges(() => run(STEPS));
  const perStep = (performance.now() - from) / STEPS;
  const verdict = count <= budget ? 'ok  ' : 'OVER';
  process.stdout.write(
    `${verdict}  ${String(count).padStart(3)} / ${budget} scavenges per ${STEPS} steps  ${perStep.toFixed(3)} ms/step  ${name}\n`,
  );
  return count <= budget;
}

const verdicts: boolean[] = [];
for (const entry of CASES) verdicts.push(await withinBudget(entry));
process.stdout.write(`${touched} contacts\n`);
process.exitCode = verdicts.every(Boolean) ? 0 : 1;
