import { Container, ParticleContainer, Texture } from 'pixi.js';
import { scavenges } from '../../../testkit/src/index.ts';
import { Camera2D, ParticleField, type ParticleInit } from '../../src/index.ts';

/**
 * Allocation budget of @kiln/render's per-frame paths (design §6): at most
 * 2 scavenges per 10k particle frames. A frame is two 120 Hz ticks and one
 * draw. Each case first runs 50k frames so the JIT has optimized it, then
 * collects, then counts the scavenges of 10k frames. Run by
 * `pnpm bench -- render`; exits 1 when a case is over budget.
 */

const FRAMES = 10_000;
const WARM_UP = 50_000;
const BUDGET = 2;
const DT = 1 / 120;
const CAP = 512;

/** A spark whose fields the bench rewrites, so spawning allocates nothing. */
const spark: { -readonly [K in keyof ParticleInit]: ParticleInit[K] } = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  life: 0.5,
  size: 1,
  gravity: 900,
  drag: 0.2,
  bounce: 0.4,
  spin: 3,
  tint: 0xff3322,
};

/** A field kept near its cap: every frame refills what died, then steps twice. */
function stepCase(): (frames: number) => void {
  const field = new ParticleField(CAP, [Texture.WHITE]);
  let n = 0;
  return (frames) => {
    for (let frame = 0; frame < frames; frame += 1) {
      while (field.count < CAP) {
        n += 1;
        spark.x = n % 640;
        spark.vx = (n % 200) - 100;
        spark.vy = -((n * 7) % 400);
        spark.life = 0.2 + (n % 50) / 100;
        field.spawn(spark);
      }
      field.step(DT, 300);
      field.step(DT, 300);
    }
    if (field.count === 0) throw new Error('the field emptied');
  };
}

/** A full field drawn into its container every frame, between ticks. */
function drawCase(): (frames: number) => void {
  const field = new ParticleField(CAP, [Texture.WHITE]);
  for (let i = 0; i < CAP; i += 1) {
    spark.x = i;
    spark.life = 1e6;
    field.spawn(spark);
  }
  const into = new ParticleContainer();
  return (frames) => {
    for (let frame = 0; frame < frames; frame += 1) {
      field.step(DT, 300);
      field.draw(into, (frame % 4) / 4);
    }
  };
}

/** The camera ticked twice and applied once a frame, shaken now and then. */
function cameraCase(): (frames: number) => void {
  const camera = new Camera2D();
  const world = new Container();
  const rng = { s: 7 };
  camera.aim(400, 300, 1.5);
  return (frames) => {
    for (let frame = 0; frame < frames; frame += 1) {
      if (frame % 90 === 0) camera.shake(0.6, rng);
      if (frame % 45 === 0) camera.kick(0.05);
      camera.tick(DT);
      camera.tick(DT);
      camera.apply(world, 0.5);
    }
  };
}

const CASES: [name: string, make: () => (frames: number) => void][] = [
  ['ParticleField.step, 512 particles refilled, 2 ticks a frame', stepCase],
  ['ParticleField.draw, 512 particles into a ParticleContainer', drawCase],
  ['Camera2D.tick twice + apply, shaken and kicked', cameraCase],
];

/**
 * Scavenges of FRAMES frames of `run`, after WARM_UP frames and, when node
 * runs with --expose-gc, a full collection so the count starts clean.
 */
async function scavengesOf(run: (frames: number) => void): Promise<number> {
  run(WARM_UP);
  const gc: unknown = Reflect.get(globalThis, 'gc');
  if (typeof gc === 'function') Reflect.apply(gc, globalThis, []);
  return scavenges(() => run(FRAMES));
}

const report: string[] = [];
let over = 0;
for (const [name, make] of CASES) {
  const found = await scavengesOf(make());
  if (found > BUDGET) over += 1;
  report.push(
    `${found > BUDGET ? 'OVER' : 'ok  '}  ${found} of ${BUDGET} scavenges allowed in ${FRAMES} frames: ${name}`,
  );
}
process.stdout.write(`${report.join('\n')}\n`);
process.exitCode = over > 0 ? 1 : 0;
