import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advance,
  composeSkin,
  createPose,
  playClip,
  type Pose,
  type Rig,
  type RigEvent,
  sample,
  skinAttachment,
  solveSocket,
  solveWorld,
  type Track,
} from '../../../../packages/rig/src/index';
import { PONIES } from '../../src/content/ponies';
import { PONY, PONY_COATS } from '../../src/rigs/pony';
import {
  PONY_LOOPING,
  PONY_MOVES,
  type PonyMove,
} from '../../src/rigs/pony-moves';
import { compiledPony } from './compiled-pony';

const MOVES = Object.keys(PONY_MOVES).filter(
  (name): name is PonyMove => name in PONY_MOVES,
);
const LEGS = ['backLeg1', 'backLeg2', 'frontLeg1', 'frontLeg2'] as const;
/** The hoof's sole, as a fraction down either leg image. */
const SOLE = 0.985;

/** The pose of `move` `t` seconds in, played once (held at its end) or looping. */
function poseOf(r: Rig, move: PonyMove, t: number, loop: boolean): Pose {
  const tracks: Track[] = [];
  playClip(tracks, 0, move, { loop }).time = t;
  const p = createPose(r);
  sample(r, tracks, 0, p);
  solveWorld(r, p, { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 });
  return p;
}

/** Ground height (negative above the track) or the lateral position of each sole. */
function soles(r: Rig, p: Pose, axis: 0 | 1 = 1): number[] {
  return LEGS.map((leg) => {
    const slot = r.slotIndex.get(leg) ?? 0;
    const image =
      PONY.skins.default?.[leg]?.[
        r.attachments[p.attachment[slot] ?? -1] ?? ''
      ];
    if (image?.type !== 'region') throw new Error(`${leg} shows no region`);
    const o = (r.boneIndex.get(leg) ?? 0) * 6;
    const down = (SOLE - image.pivot[1]) * image.h;
    return (p.world[o + axis] ?? 0) * down + (p.world[o + 4 + axis] ?? 0);
  });
}

/** Event names `move` raises over `seconds` of play at `hz`. */
function cuesOver(
  r: Rig,
  move: PonyMove,
  hz: number,
  seconds: number,
): string[] {
  const tracks: Track[] = [];
  playClip(tracks, 0, move, { loop: PONY_LOOPING.has(move) });
  const out: RigEvent[] = [];
  for (let tick = 0; tick < Math.round(seconds * hz); tick += 1)
    advance(r, tracks, hz, out);
  return out.map((event) => event.name);
}

void test('the pony rig compiles against its frames in all four coats into 9 bones, the 7 PonyView slots, a default skin plus one per coat, and the eight moves', () => {
  const r = compiledPony();
  assert.deepEqual(
    [
      r.bones,
      r.slots,
      Object.keys(PONY.skins),
      MOVES.map((move) => [move, PONY_MOVES[move].duration]),
    ],
    [
      [
        'root',
        'body',
        'tail',
        'torso',
        'head',
        'backLeg1',
        'backLeg2',
        'frontLeg1',
        'frontLeg2',
      ],
      [
        'tail',
        'backLeg1',
        'frontLeg1',
        'torso',
        'backLeg2',
        'frontLeg2',
        'head',
      ],
      ['default', 'buttercup', 'bubblegum', 'pistachio', 'midnight'],
      [
        ['breathe', 2.4],
        ['gallop', 0.48],
        ['stagger', 0.8],
        ['rampage', 0.9],
        ['victory', 1.8],
        ['dizzy', 1.6],
        ['exhausted', 2.2],
        ['taunt', 1.4],
      ],
    ],
  );
});

void test('every pony move raises each of its cues exactly once per pass at 30, 60 and 144 Hz: loops over two passes, one-shots once however long they hold', () => {
  const r = compiledPony();
  const heard = [30, 60, 144].map((hz) =>
    Object.fromEntries(
      MOVES.map((move) => {
        const d = PONY_MOVES[move].duration;
        return [
          move,
          cuesOver(
            r,
            move,
            hz,
            PONY_LOOPING.has(move) ? 2 * d - 0.5 / hz : d + 1,
          ),
        ];
      }),
    ),
  );
  const once = {
    breathe: [],
    gallop: [
      'footfall',
      'footfall',
      'footfall',
      'footfall',
      'footfall',
      'footfall',
      'footfall',
      'footfall',
    ],
    stagger: ['stumble'],
    rampage: ['paw', 'snort', 'paw', 'snort'],
    victory: ['rear', 'stomp'],
    dizzy: [],
    exhausted: ['pant', 'pant'],
    taunt: ['stamp', 'snort'],
  };
  assert.deepEqual(heard, [once, once, once]);
});

void test('no pony move keys a scale or a tint, so none can resize or brighten the pony whatever speed it plays at', () => {
  const kinds = new Set(
    MOVES.flatMap((move) =>
      PONY_MOVES[move].timelines.map((line) => line.kind),
    ),
  );
  assert.deepEqual([...kinds].sort(), ['attachment', 'rotate', 'x', 'y']);
});

void test('every looping pony move ends each channel and attachment where it starts, so its loop has no seam', () => {
  const r = compiledPony();
  const seams = [...PONY_LOOPING].flatMap((move) => {
    const start = poseOf(r, move, 0, false);
    const end = poseOf(r, move, PONY_MOVES[move].duration, false);
    const channels = [...start.local].flatMap((v, i) =>
      Math.abs(v - (end.local[i] ?? 0)) > 1e-9 ? [`${move} channel ${i}`] : [],
    );
    const shown = [...start.attachment].flatMap((v, i) =>
      v === end.attachment[i] ? [] : [`${move} slot ${i}`],
    );
    return [...channels, ...shown];
  });
  assert.deepEqual(seams, []);
});

void test('no pony move sinks a hoof more than 2.5 px into the ground, sampled 240 times through each move', () => {
  const r = compiledPony();
  const sunk = MOVES.flatMap((move) =>
    Array.from({ length: 241 }, (_, i) => {
      const t = (PONY_MOVES[move].duration * i) / 240;
      const deepest = Math.max(...soles(r, poseOf(r, move, t, false)));
      return deepest > 2.5
        ? [`${move} at ${t.toFixed(3)} s: ${deepest.toFixed(2)} px`]
        : [];
    }).flat(),
  );
  assert.deepEqual(sunk, []);
});

void test('the victory rear keeps a supporting heel on the track and both hind feet planted as Buttercup paws the air', () => {
  const r = compiledPony();
  const rear = (percent: number) =>
    poseOf(r, 'victory', (PONY_MOVES.victory.duration * percent) / 100, false);
  const planted = soles(r, rear(28), 0);
  for (let i = 0; i <= 62; i++) {
    const p = rear(i);
    const [far = 0, near = 0] = soles(r, p);
    assert.ok(Math.max(far, near) > -2.5, 'lost support at ' + i);
    if (i < 28) continue;
    const feet = soles(r, p, 0);
    for (const foot of [0, 1])
      assert.ok(
        Math.abs((feet[foot] ?? 0) - (planted[foot] ?? 0)) < 2,
        'hind hoof slipped at ' + i,
      );
  }
});

void test('the pony standing has all four soles 0.67 px above the ground and its hats socket at (41, -114), and reared up for victory the hats still ride 30.59 px from the head, turned with it', () => {
  const r = compiledPony();
  const p = poseOf(r, 'breathe', 0, false);
  assert.deepEqual(
    soles(r, p).map((v) => v.toFixed(2)),
    ['-0.67', '-0.67', '-0.67', '-0.67'],
  );
  const hats = new Float64Array(6);
  solveSocket(r, p, 'hats', hats);
  const peak = poseOf(r, 'victory', 0.504, false);
  const reared = new Float64Array(6);
  solveSocket(r, peak, 'hats', reared);
  const head = (r.boneIndex.get('head') ?? 0) * 6;
  const fromHead = Math.hypot(
    (reared[4] ?? 0) - (peak.world[head + 4] ?? 0),
    (reared[5] ?? 0) - (peak.world[head + 5] ?? 0),
  );
  assert.deepEqual(
    [
      hats[4],
      hats[5],
      fromHead.toFixed(2),
      (reared[1] ?? 0) - (peak.world[head + 1] ?? 0),
    ],
    [41, -114, '30.59', 0],
  );
});

void test('each pony coat skin dresses all seven slots in that coat: buttercup in the art as drawn, the others in their baked coats/<coat>/ frames', () => {
  const r = compiledPony();
  const torso = r.slotIndex.get('torso') ?? -1;
  const grin = r.attachmentIndex.get('face:grin') ?? -1;
  const head = r.slotIndex.get('head') ?? -1;
  const frames = PONY_COATS.map((coat) => {
    const skin = composeSkin(r, [coat]);
    const dressed = r.slots.filter((_, s) =>
      r.attachments.some((_, a) => skinAttachment(r, skin, s, a) !== null),
    );
    const torsoImage = skinAttachment(
      r,
      skin,
      torso,
      r.attachmentIndex.get('torso') ?? -1,
    );
    const grinImage = skinAttachment(r, skin, head, grin);
    return [
      dressed.length,
      torsoImage?.type === 'region' ? torsoImage.frame : null,
      grinImage?.type === 'region' ? grinImage.frame : null,
    ];
  });
  assert.deepEqual(
    [PONY_COATS, frames],
    [
      PONIES.map((pony) => pony.id),
      [
        [7, 'sprites/torso', 'faces/grin'],
        [7, 'coats/bubblegum/sprites/torso', 'coats/bubblegum/faces/grin'],
        [7, 'coats/pistachio/sprites/torso', 'coats/pistachio/faces/grin'],
        [7, 'coats/midnight/sprites/torso', 'coats/midnight/faces/grin'],
      ],
    ],
  );
});
