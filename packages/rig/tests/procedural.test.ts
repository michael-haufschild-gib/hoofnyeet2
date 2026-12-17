import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advance,
  attachmentAt,
  channelAt,
  createPose,
  IDENTITY_AFFINE,
  playClip,
  type Pose,
  type Procedural,
  type Rig,
  sample,
  slotAt,
  solveIk,
  solveWorld,
  type Track,
} from '../src/index.ts';
import { compiled } from './fixtures/arm.ts';
import { MINI } from './fixtures/mini.ts';
import { refusal } from './support/refusal.ts';

const mini = compiled(MINI);

void test('channelAt, slotAt and attachmentAt resolve MINI names to pose indexes: knee shearX at 17, slot shin at 1 and attachment tip at 3', () => {
  assert.deepEqual(
    [
      channelAt(mini, 'knee', 'shearX'),
      channelAt(mini, 'root', 'x'),
      slotAt(mini, 'shin'),
      attachmentAt(mini, 'tip'),
    ],
    [2 * 6 + 5, 0, 1, 3],
  );
});

void test('channelAt, slotAt and attachmentAt refuse names the rig lacks with a RangeError that names the nearest bone, slot or attachment', () => {
  assert.deepEqual(
    [
      refusal(() => channelAt(mini, 'kne', 'rotate')),
      refusal(() => slotAt(mini, 'shim')),
      refusal(() => attachmentAt(mini, 'thig')),
    ],
    [
      "Rig 'mini' has no bone 'kne': did you mean 'knee'?",
      "Rig 'mini' has no slot 'shim': did you mean 'shin'?",
      "Rig 'mini' has no attachment 'thig': did you mean 'thigh'?",
    ],
  );
});

/** What the sway layer reads from the sim: a tick's time plus the frame's aheadS. */
interface Sway {
  readonly time: number;
}

/**
 * A procedural layer for MINI, its indexes resolved once: the hip sways
 * with time and the shin hides past 0.4 s.
 */
function swayLayer(r: Rig): Procedural<Sway> {
  const hip = channelAt(r, 'hip', 'rotate');
  const shin = slotAt(r, 'shin');
  return (_rig, p, input) => {
    p.local[hip] = (p.local[hip] ?? 0) + Math.sin(input.time * 3) * 0.2;
    if (input.time > 0.4) p.attachment[shin] = -1;
  };
}

const sway = swayLayer(mini);

/**
 * One frame `aheadS` after the last of `ticks` ticks at `hz`: the kick
 * sampled, the sway layer on it, the knee reaching for a target that moves
 * with time, then the world solved.
 */
function frameAt(r: Rig, hz: number, ticks: number, aheadS: number): Pose {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'kick', { loop: true });
  for (let i = 0; i < ticks; i += 1) advance(r, tracks, hz, []);
  const time = ticks / hz + aheadS;
  const p = createPose(r);
  sample(r, tracks, aheadS, p);
  sway(r, p, { time });
  solveIk(r, p, 'reach', 6 + time * 4, 24, 1);
  solveWorld(r, p, IDENTITY_AFFINE);
  return p;
}

void test('sample, a Procedural layer fed sim time, solveIk and solveWorld give the same MINI pose for the same moment at 30, 60 and 144 Hz, within 1e-9', () => {
  const moments = [
    {
      at: 0.5,
      frames: [
        frameAt(mini, 30, 15, 0),
        frameAt(mini, 60, 30, 0),
        frameAt(mini, 144, 72, 0),
      ],
    },
    {
      at: 0.51,
      frames: [
        frameAt(mini, 30, 15, 0.01),
        frameAt(mini, 60, 30, 0.01),
        frameAt(mini, 144, 73, 0.51 - 73 / 144),
      ],
    },
  ];
  const spread = moments.map(({ at, frames }) => {
    const [first, ...rest] = frames;
    const worst = rest.reduce((most, p) => {
      const local = p.local.reduce(
        (m, v, i) => Math.max(m, Math.abs(v - (first?.local[i] ?? 0))),
        0,
      );
      const world = p.world.reduce(
        (m, v, i) => Math.max(m, Math.abs(v - (first?.world[i] ?? 0))),
        0,
      );
      return Math.max(most, local, world);
    }, 0);
    return {
      at,
      close: worst < 1e-9,
      attachments: frames.map((p) => [...p.attachment]),
    };
  });
  assert.deepEqual(spread, [
    {
      at: 0.5,
      close: true,
      attachments: [
        [0, -1, 3],
        [0, -1, 3],
        [0, -1, 3],
      ],
    },
    {
      at: 0.51,
      close: true,
      attachments: [
        [0, -1, 3],
        [0, -1, 3],
        [0, -1, 3],
      ],
    },
  ]);
});
