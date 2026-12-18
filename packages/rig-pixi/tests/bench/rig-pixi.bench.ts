import {
  composeSkin,
  createPose,
  playClip,
  type Pose,
  sample,
  solveWorld,
  type Track,
} from '../../../rig/src/index.ts';
import { createScope } from '../../../core/src/index.ts';
import { scavenges } from '../../../testkit/src/index.ts';
import { RigView } from '../../src/index.ts';
import { puppet, puppetArt } from '../fixtures/puppet.ts';

/**
 * Allocation budget of RigView.apply (design §6): at most 2 scavenges per
 * 10k applies. Each case cycles through poses solved in advance, so apply
 * alone is measured: slot transforms, tints, attachment swaps and socket
 * placement. A case runs 50k applies so the JIT settles, then counts the
 * scavenges of 10k. Run by `pnpm bench -- rig-pixi` (node --expose-gc);
 * exits 1 when a case is over budget.
 */

const APPLIES = 10_000;
const SETTLE = 50_000;
const BUDGET = 2;
/** Poses each case cycles through, so no two applies in a row are alike. */
const SWEEP = 16;

/** SWEEP poses of the puppet along `clip`, facing left for odd ones. */
function poses(clip: string): Pose[] {
  const r = puppet();
  return Array.from({ length: SWEEP }, (_, k) => {
    const tracks: Track[] = [];
    playClip(tracks, 0, clip, { loop: true }).time = k / SWEEP;
    const pose = createPose(r);
    sample(r, tracks, 0, pose);
    solveWorld(r, pose, {
      a: k % 2 === 0 ? 1 : -1,
      b: 0,
      c: 0,
      d: 1,
      tx: 200 + k,
      ty: 120,
    });
    pose.orderChanged = false;
    return pose;
  });
}

/** A puppet view in the default skin with both sockets, applying `clip`'s poses in turn. */
function applyCase(clip: string): (n: number) => void {
  const r = puppet();
  const view = new RigView(r, puppetArt(), createScope('bench'));
  view.skin(composeSkin(r, ['default']));
  view.socket('hat');
  view.socket('hand');
  const sweep = poses(clip);
  return (n) => {
    for (let i = 0; i < n; i += 1) {
      const pose = sweep[i % SWEEP];
      if (pose !== undefined) view.apply(pose);
    }
  };
}

/**
 * Settles `work`, starts it from a clean young generation (gc exists under
 * --expose-gc), counts the scavenges of APPLIES applies and prints the
 * verdict; true within budget.
 */
async function withinBudget(
  label: string,
  work: (n: number) => void,
): Promise<boolean> {
  work(SETTLE);
  const collect: unknown = Reflect.get(globalThis, 'gc');
  if (typeof collect === 'function') Reflect.apply(collect, globalThis, []);
  const count = await scavenges(() => work(APPLIES));
  const within = count <= BUDGET;
  process.stdout.write(
    `${within ? 'ok  ' : 'OVER'}  ${count} / ${BUDGET} scavenges per ${APPLIES} applies  ${label}\n`,
  );
  return within;
}

const verdicts = [
  await withinBudget(
    'apply: puppet wave, every slot moving and the arm tint fading, two sockets',
    applyCase('wave'),
  ),
  await withinBudget(
    'apply: puppet grin, the face and halo swapping in and out',
    applyCase('grin'),
  ),
];
process.exitCode = verdicts.every(Boolean) ? 0 : 1;
