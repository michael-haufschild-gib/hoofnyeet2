import {
  createPose,
  IDENTITY_AFFINE,
  playClip,
  type Rig,
  sample,
  setupPose,
  solveIk,
  solveSocket,
  solveWorld,
  type Track,
} from '../../src/index.ts';
import { scavenges } from '../../../testkit/src/index.ts';
import { ARM, compiled } from '../fixtures/arm.ts';
import { limb, type LimbOptions } from '../fixtures/limb.ts';
import { MINI } from '../fixtures/mini.ts';
import { PONY, type PonyInput, ponyLayer } from '../fixtures/pony.ts';

/**
 * Allocation budget of @kiln/rig's per-frame path (design §6): at most 2
 * scavenges per 10k pose evaluations, each a whole frame's pose (sample or
 * setupPose, procedural layers, solveIk, solveWorld, sockets). A case runs
 * 50k evaluations so the JIT settles, then counts the scavenges of 10k.
 * Run by `pnpm bench -- rig` (node --expose-gc); exits 1 when a case is
 * over budget.
 */

const EVALS = 10_000;
const SETTLE = 50_000;
const BUDGET = 2;
/** Frame offsets each case sweeps, so no two evaluations in a row are alike. */
const SWEEP = 16;

/** Evaluates `tracks` on `r` n times, at a sweep of frame offsets, into one pose. */
function evaluate(r: Rig, tracks: readonly Track[]): (n: number) => void {
  const pose = createPose(r);
  return (n) => {
    for (let i = 0; i < n; i += 1) {
      sample(r, tracks, (i % SWEEP) / 960, pose);
      solveWorld(r, pose, IDENTITY_AFFINE);
    }
  };
}

/** The arm with a crossfade on track 0 and an additive nod on track 1. */
function armCase(): (n: number) => void {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'lift', { loop: true });
  playClip(tracks, 0, 'drop', { loop: true, mixDuration: 1e6 });
  playClip(tracks, 1, 'nod', { loop: true }).additive = true;
  return evaluate(compiled(ARM), tracks);
}

/** MINI's kick: bezier, stepped and linear keys, a tint, an attachment and a draw order. */
function kickCase(): (n: number) => void {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'kick', { loop: true }).time = 0.45;
  return evaluate(compiled(MINI), tracks);
}

/**
 * MINI's kick with its unevenly scaled hip and sheared knee reaching for a
 * target that sweeps across, so the pair is solved by Newton steps, then
 * the heel socket read.
 */
function reachCase(): (n: number) => void {
  const r = compiled(MINI);
  const tracks: Track[] = [];
  playClip(tracks, 0, 'kick', { loop: true }).time = 0.45;
  const pose = createPose(r);
  const heel = new Float64Array(6);
  return (n) => {
    for (let i = 0; i < n; i += 1) {
      const k = i % SWEEP;
      sample(r, tracks, k / 960, pose);
      solveIk(r, pose, 'reach', 2 + k, 24 - k * 0.5, 1);
      solveWorld(r, pose, IDENTITY_AFFINE);
      solveSocket(r, pose, 'heel', heel);
    }
  };
}

/**
 * The limb built from `o`, its pair reaching for the targets
 * (x0 + dx k, y0 + dy k) as k sweeps, then its upper bone alone turning
 * halfway toward (30, 30) when `point` is set.
 */
function limbSweep(
  o: LimbOptions,
  target: readonly [x0: number, dx: number, y0: number, dy: number],
  point: boolean,
): (n: number) => void {
  const r = limb(o);
  const pose = createPose(r);
  const [x0, dx, y0, dy] = target;
  return (n) => {
    for (let i = 0; i < n; i += 1) {
      const k = i % SWEEP;
      setupPose(r, pose);
      solveIk(r, pose, 'reach', x0 + dx * k, y0 + dy * k, 1);
      if (point) solveIk(r, pose, 'point', 30, 30, 0.5);
      solveWorld(r, pose, IDENTITY_AFFINE);
    }
  };
}

/** The limb's evenly scaled pair toward a sweep of targets in and out of reach, then its upper bone alone. */
function limbCase(): (n: number) => void {
  return limbSweep({}, [-10, 4, 40, -2], true);
}

/**
 * The limb with its upper bone scaled 0.5 by 1.5, whose reach peaks part
 * way through the fold, toward a sweep of targets in and out of reach: the
 * longest and shortest reach are found before the fold.
 */
function unevenCase(): (n: number) => void {
  return limbSweep(
    { upper: { scaleX: 0.5, scaleY: 1.5 } },
    [2, 3, 20, -1],
    false,
  );
}

/**
 * The pony along a kick, facing left, with its hats and hoof sockets. Its
 * procedural layer is game code, so each frame copies in the channels
 * ponyLayer wrote for that moment, computed once here.
 */
function ponyCase(): (n: number) => void {
  const r = compiled(PONY);
  const pose = createPose(r);
  const socket = new Float64Array(6);
  const root = { a: -1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
  const layer = ponyLayer(r);
  const posed = Array.from({ length: SWEEP }, (_, k) => {
    const input: PonyInput = {
      time: 1 + k * 0.02,
      kick: { at: 1, grade: k % 2 === 0 ? 'perfect' : 'good', y: 80 },
      beat: 0.5,
      zero: 0,
    };
    setupPose(r, pose);
    layer(r, pose, input);
    return Float64Array.from(pose.local);
  });
  return (n) => {
    for (let i = 0; i < n; i += 1) {
      const local = posed[i % SWEEP];
      if (local === undefined) continue;
      setupPose(r, pose);
      pose.local.set(local);
      solveWorld(r, pose, root);
      solveSocket(r, pose, 'hats', socket);
      solveSocket(r, pose, 'hoof', socket);
    }
  };
}

const CASES = new Map([
  ['sample + solveWorld, arm crossfade under an additive track', armCase],
  ['sample + solveWorld, MINI kick with every timeline kind', kickCase],
  [
    'pose + IK: MINI kick, uneven pair reaching a moving target, a socket',
    reachCase,
  ],
  ['pose + IK: limb pair and single bone, in and out of reach', limbCase],
  [
    'pose + IK: limb pair whose uneven upper bone reaches past straight',
    unevenCase,
  ],
  ['pose: pony kick facing left, hats and hoof sockets', ponyCase],
]);

const gc: unknown = Reflect.get(globalThis, 'gc');
let failures = 0;
for (const [label, make] of CASES) {
  const work = make();
  work(SETTLE);
  if (typeof gc === 'function') Reflect.apply(gc, globalThis, []);
  const count = await scavenges(() => work(EVALS));
  failures += count > BUDGET ? 1 : 0;
  process.stdout.write(
    `${count > BUDGET ? 'OVER' : 'ok  '}  ${count} / ${BUDGET} scavenges per ${EVALS} evaluations  ${label}\n`,
  );
}
process.exitCode = failures > 0 ? 1 : 0;
