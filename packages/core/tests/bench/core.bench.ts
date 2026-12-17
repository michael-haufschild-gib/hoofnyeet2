import {
  createGovernor,
  dmath,
  ease,
  InputLogRecorder,
  nextRandom,
  Runner,
  type SimDef,
  type Stream,
} from '../../src/index.ts';
import { ManualClock, scavenges } from '../support/testkit.ts';

/**
 * Allocation budget of @kiln/core's hot paths (design §6): at most 2
 * scavenges per 100k sim steps. Each case first runs 500k iterations so the
 * JIT has optimized it (unoptimized code boxes numbers), collects, then
 * counts the scavenges of 100k iterations. Run by `pnpm bench -- core`, which
 * starts node with --expose-gc; exits 1 when a case is over budget.
 */

const STEPS = 100_000;
const WARM_UP = 500_000;
const BUDGET = 2;
const HZ = 120;

interface BenchState {
  count: number;
  sum: number;
  time: number;
}

interface BenchEvent {
  readonly type: 'beat';
}

const BEAT: BenchEvent = Object.freeze({ type: 'beat' });

/** A sim that allocates nothing: counters, and one shared event every 60 ticks. */
const benchSim: SimDef<BenchState, 'L' | 'R', BenchEvent, null> = {
  id: 'bench',
  rules: 1,
  hz: HZ,
  create: () => ({ count: 0, sum: 0, time: 0 }),
  step(s, actions, out) {
    for (let i = 0; i < actions.length; i += 1)
      s.sum += actions[i] === 'L' ? 1 : 2;
    s.count += 1;
    s.time = s.count / HZ;
    if (s.count % 60 === 0) out.push(BEAT);
  },
  time: (s) => s.time,
  summary: (s) => ({ count: s.count, sum: s.sum }),
};

/** A Runner on a ManualClock, stepped 2 ticks per 1/60 s frame with a tap every 24 ticks. */
function runnerCase(logged: boolean): (steps: number) => void {
  const clock = new ManualClock(1000);
  const state = benchSim.create(null, []);
  const log = logged
    ? new InputLogRecorder(benchSim, null, state, [])
    : undefined;
  const runner = new Runner(benchSim, state, { clock, log });
  let ticked = 0;
  const onTick = () => {
    ticked += 1;
  };
  return (steps) => {
    const until = runner.tick + steps;
    while (runner.tick < until) {
      if (runner.tick % 24 === 0) runner.input('L', clock.ms - 2);
      clock.advance(1 / 60);
      runner.frame(onTick);
    }
    if (ticked < steps) throw new Error('the runner stepped too little');
  };
}

/** n draws from one stream. Sums stay in locals, so the harness boxes no numbers. */
function randomCase(): (steps: number) => void {
  const st: Stream = { s: 11 };
  return (steps) => {
    let sum = 0;
    for (let i = 0; i < steps; i += 1) sum += nextRandom(st);
    if (!(sum > 0)) throw new Error('nextRandom drew nothing');
  };
}

/** One dmath call per step, cycling through all seven functions over a sweep of arguments. */
function dmathCase(): (steps: number) => void {
  return (steps) => {
    let sum = 0;
    for (let i = 0; i < steps; i += 1) {
      const x = (i % 1000) * 0.0137 - 6;
      const pick = i % 7;
      if (pick === 0) sum += dmath.sin(x);
      else if (pick === 1) sum += dmath.cos(x);
      else if (pick === 2) sum += dmath.atan2(x, 1.5);
      else if (pick === 3) sum += dmath.acos(x / 8);
      else if (pick === 4) sum += dmath.exp(x);
      else if (pick === 5) sum += dmath.ipow(x, 5);
      else sum += dmath.hypot(x, 2);
    }
    if (Number.isNaN(sum)) throw new Error('dmath returned NaN');
  };
}

/** Every easing curve at a sweep of progress values. */
function easeCase(): (steps: number) => void {
  const curves = Object.values(ease);
  return (steps) => {
    let sum = 0;
    for (let i = 0; i < steps; i += 1)
      sum += (curves[i % curves.length] ?? ease.linear)((i % 997) / 996);
    if (Number.isNaN(sum)) throw new Error('an easing curve returned NaN');
  };
}

/**
 * One governor frame per step: 60 Hz frames, every tenth 40 ms late in
 * alternate 30 s stretches, so tiers go down and back up; calm every other
 * second and a load every 1800 frames.
 */
function governorCase(): (steps: number) => void {
  const governor = createGovernor();
  let ms = 0;
  let frames = 0;
  return (steps) => {
    let tiers = 0;
    for (let i = 0; i < steps; i += 1) {
      frames += 1;
      const janky = Math.floor(ms / 30_000) % 2 === 0;
      ms += janky && frames % 10 === 0 ? 40 : 16;
      if (frames % 1800 === 0) governor.load(ms);
      tiers += governor.frame(ms, Math.floor(ms / 1000) % 2 === 0);
    }
    if (!(tiers > 0)) throw new Error('the governor never left tier 0');
  };
}

const CASES: [name: string, make: () => (steps: number) => void][] = [
  ['Runner.frame, 120 Hz, a tap every 24 ticks', () => runnerCase(false)],
  ['Runner.frame + InputLogRecorder', () => runnerCase(true)],
  ['nextRandom', randomCase],
  ['dmath, one call per step across its 7 functions', dmathCase],
  ['ease, one call per step across its 12 curves', easeCase],
  ['Governor.frame, 60 Hz with late stretches and loads', governorCase],
];

/** Collects garbage when node runs with --expose-gc, so each count starts clean. */
function collect(): void {
  const gc: unknown = Reflect.get(globalThis, 'gc');
  if (typeof gc === 'function') Reflect.apply(gc, globalThis, []);
}

let over = 0;
for (const [name, make] of CASES) {
  const run = make();
  run(WARM_UP);
  collect();
  const started = performance.now();
  const count = await scavenges(() => run(STEPS));
  const ms = performance.now() - started;
  if (count > BUDGET) over += 1;
  process.stdout.write(
    `${count > BUDGET ? 'OVER' : 'ok  '}  ${String(count).padStart(2)} / ${BUDGET} scavenges per ${STEPS} steps  ${ms.toFixed(0).padStart(4)} ms  ${name}\n`,
  );
}
process.exitCode = over > 0 ? 1 : 0;
