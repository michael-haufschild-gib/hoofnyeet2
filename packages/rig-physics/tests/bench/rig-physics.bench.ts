import { loadPhysics } from '../../../physics/src/index.ts';
import { createPose } from '../../../rig/src/index.ts';
import { scavenges } from '../../../testkit/src/index.ts';
import { Ragdoll } from '../../src/index.ts';
import { compiled } from '../fixtures/doll.ts';
import { poseAt, SPEC, STEP_S, WORLD } from '../support/doll.ts';

/**
 * Allocation counts of a ragdoll's per-tick calls on the doll: drive toward
 * a pose that changes every tick (so every joint's motor is sent), then
 * readInto. One case leaves the world unstepped, measuring the ragdoll's
 * own work; the other is a whole physics tick, where Rapier's step and the
 * typed-array views its read bindings make cost a scavenge or two. Each
 * case runs 20k ticks first, collects, then counts 10k. Run by
 * `pnpm bench -- rig-physics` (node --expose-gc); exits 1 over budget.
 */

const TICKS = 10_000;
const WARM_UP = 20_000;
const physics = await loadPhysics();

/** The doll launched mid-gallop, and a tick that drives it, maybe steps it, and reads it back. */
function dollTick(step: boolean): (ticks: number) => void {
  const r = compiled();
  const world = physics.world(WORLD);
  const ragdoll = Ragdoll.fromPose(
    world,
    r,
    poseAt(r, 'gallop', 0.3),
    poseAt(r, 'gallop', 0.3 - STEP_S),
    STEP_S,
    SPEC,
  );
  const targets = Array.from({ length: 16 }, (_, k) =>
    poseAt(r, 'gallop', k / 16),
  );
  const weight = new Float64Array(r.bones.length).fill(0.5);
  const drawn = createPose(r);
  return (ticks) => {
    for (let t = 0; t < ticks; t += 1) {
      const target = targets[t % targets.length];
      if (target !== undefined) ragdoll.drive(target, weight);
      if (step) world.step();
      ragdoll.readInto(drawn);
    }
  };
}

const CASES = [
  {
    name: 'drive + readInto, world unstepped: the ragdoll alone',
    budget: 2,
    tick: dollTick(false),
  },
  {
    name: 'drive + step + readInto: a whole physics tick',
    budget: 4,
    tick: dollTick(true),
  },
];

let over = 0;
for (const { name, budget, tick } of CASES) {
  tick(WARM_UP);
  const gc: unknown = Reflect.get(globalThis, 'gc');
  if (typeof gc === 'function') Reflect.apply(gc, globalThis, []);
  const count = await scavenges(() => tick(TICKS));
  if (count > budget) over += 1;
  process.stdout.write(
    `${count > budget ? 'OVER' : 'ok  '}  ${count} / ${budget} scavenges per ${TICKS} ticks  ${name}\n`,
  );
}
process.exitCode = over === 0 ? 0 : 1;
