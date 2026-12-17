import assert from 'node:assert/strict';
import test from 'node:test';
import fc from 'fast-check';
import {
  channelAt,
  createPose,
  IDENTITY_AFFINE,
  type Pose,
  type Rig,
  solveIk,
  solveWorld,
} from '../src/index.ts';
import { distance, limb, originOf, tipOf, turn } from './fixtures/limb.ts';

const RUNS = { seed: 20261217, numRuns: 500 };
/** Rotations of the lower bone the reach oracle tries over a full turn. */
const SWEEP = 720;

/** A chain, a frame and a target fast-check draws, for the reach properties. */
const chains = fc.record({
  turn: fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
  scale: fc.double({ min: 0.25, max: 4, noNaN: true }),
  mirror: fc.boolean(),
  baseX: fc.double({ min: -50, max: 50, noNaN: true }),
  baseY: fc.double({ min: -50, max: 50, noNaN: true }),
  upper: fc.double({ min: 5, max: 60, noNaN: true }),
  upperScaleX: fc.double({ min: 0.4, max: 2.5, noNaN: true }),
  upperScaleY: fc.double({ min: 0.4, max: 2.5, noNaN: true }),
  upperMirror: fc.boolean(),
  upperShear: fc.double({ min: -0.5, max: 0.5, noNaN: true }),
  lower: fc.double({ min: 5, max: 60, noNaN: true }),
  offsetY: fc.double({ min: -10, max: 10, noNaN: true }),
  lowerShear: fc.double({ min: -0.5, max: 0.5, noNaN: true }),
  pose: fc.tuple(
    fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
    fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
  ),
  bend: fc.constantFrom<1 | -1>(1, -1),
  reach: fc.double({ min: 0.02, max: 0.98, noNaN: true }),
  beyond: fc.boolean(),
  outside: fc.double({ min: 1.01, max: 3, noNaN: true }),
  inside: fc.double({ min: 0.1, max: 0.99, noNaN: true }),
  heading: fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
});

type Chain = typeof chains extends fc.Arbitrary<infer T> ? T : never;

/** The chain's limb: base, upper and lower placed, scaled and sheared as drawn. */
function chainOf(c: Chain): Rig {
  return limb({
    base: {
      x: c.baseX,
      y: c.baseY,
      rotation: c.turn,
      scaleX: c.scale,
      scaleY: c.mirror ? -c.scale : c.scale,
    },
    upper: {
      rotation: c.pose[0],
      length: c.upper,
      scaleX: c.upperScaleX,
      scaleY: c.upperMirror ? -c.upperScaleY : c.upperScaleY,
      shearX: c.upperShear,
    },
    lower: {
      x: c.upper,
      y: c.offsetY,
      rotation: c.pose[1],
      shearX: c.lowerShear,
      length: c.lower,
    },
    bend: c.bend,
  });
}

/** The way bend 1 turns on screen, flipped by a mirrored base and by bend -1. */
function sideOf(c: Chain): number {
  return c.mirror ? -c.bend : c.bend;
}

/**
 * The shortest and longest hip-to-tip distance the chain shows with its
 * lower bone turned to each of SWEEP rotations folding on its bend's side:
 * an oracle that knows nothing of the solver, always inside the true range.
 */
function reachRange(r: Rig, c: Chain): { shortest: number; longest: number } {
  const p = createPose(r);
  const at = channelAt(r, 'lower', 'rotate');
  const range = { shortest: Number.POSITIVE_INFINITY, longest: 0 };
  for (let k = 0; k < SWEEP; k += 1) {
    p.local[at] = -Math.PI + (2 * Math.PI * k) / SWEEP;
    solveWorld(r, p, IDENTITY_AFFINE);
    const hip = originOf(r, p, 'upper');
    const tip = tipOf(r, p, 'lower');
    if (turn(hip, originOf(r, p, 'lower'), tip) * sideOf(c) < 0) continue;
    range.shortest = Math.min(range.shortest, distance(hip, tip));
    range.longest = Math.max(range.longest, distance(hip, tip));
  }
  return range;
}

/** The point `d` px from the chain's hip at its heading. */
function targetAt(r: Rig, p: Pose, c: Chain, d: number): [number, number] {
  const [x, y] = originOf(r, p, 'upper');
  return [x + d * Math.cos(c.heading), y + d * Math.sin(c.heading)];
}

/**
 * The chain's limb in its drawn pose with the world solved, and the reach
 * range the oracle finds for it.
 */
function posed(c: Chain) {
  const r = chainOf(c);
  const range = reachRange(r, c);
  const p = createPose(r);
  solveWorld(r, p, IDENTITY_AFFINE);
  return { r, p, ...range };
}

/** The hip, knee and tip after solving 'reach' toward `target` and the world. */
function reached(r: Rig, p: Pose, target: readonly [number, number]) {
  solveIk(r, p, 'reach', target[0], target[1], 1);
  solveWorld(r, p, IDENTITY_AFFINE);
  return {
    hip: originOf(r, p, 'upper'),
    knee: originOf(r, p, 'lower'),
    tip: tipOf(r, p, 'lower'),
  };
}

/** The local channels `after` changed from `before`, other than the turns and the target bone's place. */
function changedChannels(
  r: Rig,
  before: Float64Array,
  after: Float64Array,
): number[] {
  const free = new Set([
    channelAt(r, 'upper', 'rotate'),
    channelAt(r, 'lower', 'rotate'),
    channelAt(r, 'aim', 'x'),
    channelAt(r, 'aim', 'y'),
  ]);
  return [...after.keys()].filter(
    (i) => !free.has(i) && after[i] !== before[i],
  );
}

void test('solveIk lands any chain on any target within its reach, only turning its bones, keeping the upper segment and folding by its bend, under any frame and any scale, shear or mirror of the upper bone (fast-check)', () => {
  fc.assert(
    fc.property(chains, (c) => {
      const { r, p, shortest, longest } = posed(c);
      const before = Float64Array.from(p.local);
      const segment = distance(
        originOf(r, p, 'upper'),
        originOf(r, p, 'lower'),
      );
      const [tx, ty] = targetAt(
        r,
        p,
        c,
        shortest + (longest - shortest) * c.reach,
      );
      const { hip, knee, tip } = reached(r, p, [tx, ty]);
      const tolerance = 1e-9 * longest;
      assert.deepEqual(
        [
          distance(tip, [tx, ty]) < tolerance,
          Math.abs(distance(hip, knee) - segment) < tolerance,
          changedChannels(r, before, p.local),
          Math.sign(turn(hip, knee, tip)),
        ],
        [true, true, [], sideOf(c)],
        JSON.stringify(c),
      );
    }),
    RUNS,
  );
});

void test('solveIk stops any chain on the line to a target out of its reach: beyond its longest reach at least as far out as any fold gets, inside its shortest no further out than any fold gets (fast-check)', () => {
  fc.assert(
    fc.property(chains, (c) => {
      const { r, p, shortest, longest } = posed(c);
      const target = targetAt(
        r,
        p,
        c,
        c.beyond ? longest * c.outside : shortest * c.inside,
      );
      const { hip, tip } = reached(r, p, target);
      const out = distance(hip, tip);
      const toward = distance(hip, target);
      const onLine: [number, number] = [
        hip[0] + ((target[0] - hip[0]) * out) / toward,
        hip[1] + ((target[1] - hip[1]) * out) / toward,
      ];
      const tolerance = 1e-9 * longest;
      assert.deepEqual(
        [
          distance(tip, onLine) < tolerance,
          c.beyond ? out > longest - tolerance : out < shortest + tolerance,
        ],
        [true, true],
        JSON.stringify(c),
      );
    }),
    RUNS,
  );
});
