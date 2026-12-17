import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advance,
  compileRig,
  createPose,
  dumpPose,
  IDENTITY_AFFINE,
  playClip,
  type Pose,
  type Rig,
  sample,
  solveWorld,
  type Track,
} from '../src/index.ts';
import { ARM, channel, compiled, near, shown } from './fixtures/arm.ts';

const r = compiled(ARM);

/** `tracks` sampled `aheadS` past their last tick into a fresh pose. */
function posed(tracks: readonly Track[], aheadS = 0): Pose {
  const p = createPose(r);
  sample(r, tracks, aheadS, p);
  return p;
}

/** The arm's rotation and x and the hand's y, the channels lift and drop drive. */
function driven(p: Pose): number[] {
  return [
    near(channel(r, p, 'arm', 'rotate')),
    near(channel(r, p, 'arm', 'x')),
    near(channel(r, p, 'hand', 'y')),
  ];
}

/** Advances `tracks` `ticks` times at `hz`, dropping events. */
function tick(tracks: Track[], hz: number, ticks: number): void {
  for (let i = 0; i < ticks; i += 1) advance(r, tracks, hz, []);
}

/** lift on track 0, then drop fading in over it for 0.4 s, advanced 6 ticks of 60 Hz: a quarter of the way. */
function crossfading(): Track[] {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'lift');
  playClip(tracks, 0, 'drop', { mixDuration: 0.4 });
  tick(tracks, 60, 6);
  return tracks;
}

void test('sample with no tracks leaves the setup pose: arm turned 0.5 at scaleX 2, attachments bare and fist, glow hidden', () => {
  const p = posed([]);
  assert.deepEqual(
    [
      near(channel(r, p, 'arm', 'rotate')),
      near(channel(r, p, 'arm', 'scaleX')),
      shown(r, p),
    ],
    [0.5, 2, ['bare', 'fist', 'none']],
  );
});

void test('sample of a lift-to-drop crossfade a quarter through blends rotate 1.5 to 3.5, x 4 back to the pose 0 and y 0 to drop 2 by 0.25', () => {
  assert.deepEqual(driven(posed(crossfading())), [2, 3, 0.5]);
});

void test('sample 0.1 s ahead of a crossfade a quarter through weighs the incoming drop by a half, between this tick and the next', () => {
  assert.deepEqual(driven(posed(crossfading(), 0.1)), [2.5, 2, 1]);
});

/** Every number a pose holds before solveWorld, for exact comparison. */
function unsolved(p: Pose): number[][] {
  return [[...p.local], [...p.attachment], [...p.rgba], [...p.order]];
}

void test('sample one tick ahead gives bit for bit the pose the next advance reaches, through a crossfade, a loop wrap and a fade ending', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'beat', { loop: true });
  playClip(tracks, 1, 'lift');
  tick(tracks, 60, 20);
  playClip(tracks, 1, 'drop', { mixDuration: 0.1 });
  const mismatches: number[] = [];
  for (let i = 0; i < 40; i += 1) {
    const ahead = JSON.stringify(unsolved(posed(tracks, 1 / 60)));
    advance(r, tracks, 60, []);
    if (JSON.stringify(unsolved(posed(tracks))) !== ahead) mismatches.push(i);
  }
  assert.deepEqual([mismatches, tracks[1]?.from], [[], null]);
});

void test('sample of lift at track alpha 0.5 moves each driven channel halfway from the setup pose: rotate 1, x 2, tint 0x808080ff', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'lift').alpha = 0.5;
  const p = posed(tracks);
  assert.deepEqual([...driven(p), p.rgba[0]], [1, 2, 0, 0x808080ff]);
});

void test('sample of drop on track 1 over lift on track 0 replaces the arm rotation with 3.5 and keeps lift x 4 that drop does not drive', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'lift');
  playClip(tracks, 1, 'drop');
  assert.deepEqual(driven(posed(tracks)), [3.5, 4, 2]);
});

void test('sample of an additive nod at alpha 0.5 over lift adds half its offsets: rotate 1.5 + 0.25 and scaleX 2 + 2 x 0.5 x 0.5', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'lift');
  const nod = playClip(tracks, 1, 'nod');
  nod.additive = true;
  nod.alpha = 0.5;
  const p = posed(tracks);
  assert.deepEqual(
    [
      near(channel(r, p, 'arm', 'rotate')),
      near(channel(r, p, 'arm', 'scaleX')),
    ],
    [1.75, 2.5],
  );
});

void test('sample stacks two additive tracks on the setup pose and fades an additive nod in by its mix: rotate 0.5 + 0.5 + 0.5 x 0.5', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'nod').additive = true;
  playClip(tracks, 1, 'nod', { mixDuration: 0.2 }).additive = true;
  tick(tracks, 10, 1);
  assert.deepEqual(near(channel(r, posed(tracks), 'arm', 'rotate')), 1.25);
});

void test('sample fades a track in over the tracks below from an empty track, rotate 0.5 to lift 1.5 halfway through a 0.2 s fade', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'lift', { mixDuration: 0.2 });
  tick(tracks, 10, 1);
  assert.deepEqual(driven(posed(tracks)), [1, 2, 0]);
});

void test('sample fades a track out to the tracks below after playClip with null, drop over lift halfway back after 0.1 of 0.2 s', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'lift');
  playClip(tracks, 1, 'drop');
  playClip(tracks, 1, null, { mixDuration: 0.2 });
  tick(tracks, 10, 1);
  const halfway = driven(posed(tracks));
  tick(tracks, 10, 1);
  assert.deepEqual(
    [halfway, driven(posed(tracks)), tracks[1]?.from],
    [[2.5, 4, 1], [1.5, 4, 0], null],
  );
});

void test('sample switches attachments and the draw order to the clip that weighs at least half, setting orderChanged only on a change', () => {
  const tracks = crossfading();
  const p = createPose(r);
  p.orderChanged = false;
  sample(r, tracks, 0, p);
  const quarter = [shown(r, p), [...p.order], p.orderChanged];
  p.orderChanged = false;
  sample(r, tracks, 0, p);
  const again = p.orderChanged;
  tick(tracks, 60, 12);
  sample(r, tracks, 0, p);
  assert.deepEqual(
    [quarter, again, [shown(r, p), [...p.order], p.orderChanged]],
    [
      [['sleeve', 'fist', 'none'], [1, 0, 2], true],
      false,
      [['bare', 'palm', 'none'], [0, 1, 2], true],
    ],
  );
});

void test('sample holds a one-shot clip at its last frame and wraps a looping one: hand x 10 + 8 at 2 s of once, hand rotate 0.5 at 0.75 s of beat', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'once');
  playClip(tracks, 1, 'beat', { loop: true });
  const at = (time: number) => {
    for (const track of tracks) track.time = time;
    return posed(tracks);
  };
  const late = at(2);
  const wrapped = at(0.75);
  assert.deepEqual(
    [
      near(channel(r, late, 'hand', 'x')),
      near(channel(r, wrapped, 'hand', 'rotate')),
      near(channel(r, wrapped, 'hand', 'x')),
    ],
    [18, 0.5, 18],
  );
});

void test('sample reads the tracks without changing them and gives the same solved pose for the same tracks every time', () => {
  const tracks = crossfading();
  const before = JSON.stringify(tracks);
  const first = posed(tracks, 0.004);
  const second = posed(tracks, 0.004);
  solveWorld(r, first, IDENTITY_AFFINE);
  solveWorld(r, second, IDENTITY_AFFINE);
  assert.deepEqual(
    [JSON.stringify(tracks), dumpPose(r, first)],
    [before, dumpPose(r, second)],
  );
});

void test('sample throws a RangeError naming the nearest clip when a track plays a clip the rig lacks', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'lifft');
  assert.throws(() => posed(tracks), {
    name: 'RangeError',
    message:
      "A track plays clip 'lifft', which rig 'arm' does not have: did you mean 'lift'?",
  });
});

/** One bone and two clips whose x keys differ in magnitude, where a fade's last step is not exact in floating point. */
function farApart(): Rig {
  const result = compileRig({
    id: 'far',
    bones: [{ name: 'b', parent: null, x: 0, y: 0, rotation: 0, length: 0 }],
    slots: [],
    skins: {},
    clips: {
      out: {
        duration: 1,
        timelines: [
          { kind: 'x', bone: 'b', keys: [{ t: 0, v: -35.94290912151337 }] },
        ],
      },
      in: {
        duration: 1,
        timelines: [
          { kind: 'x', bone: 'b', keys: [{ t: 0, v: 0.00010231399536132813 }] },
        ],
      },
    },
  });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

void test('sample one tick ahead matches the next tick bit for bit on the tick a 0.1 s fade ends, at 30, 60 and 144 Hz and track alpha 1, 0.7 and 0.3', () => {
  const far = farApart();
  const mismatches: string[] = [];
  for (const hz of [30, 60, 144])
    for (const alpha of [1, 0.7, 0.3]) {
      const tracks: Track[] = [];
      playClip(tracks, 0, 'out', { loop: true }).alpha = alpha;
      playClip(tracks, 0, 'in', { loop: true, mixDuration: 0.1 });
      const p = createPose(far);
      for (let i = 0; i < Math.ceil(0.1 * hz) + 2; i += 1) {
        sample(far, tracks, 1 / hz, p);
        const ahead = p.local[0];
        advance(far, tracks, hz, []);
        sample(far, tracks, 0, p);
        if (p.local[0] !== ahead)
          mismatches.push(`${hz} Hz alpha ${alpha} tick ${i}`);
      }
    }
  assert.deepEqual(mismatches, []);
});

void test('sample reads a clip fading out at its own speed: beat at fromSpeed 2 and 0.05 s ahead is at 0.9 s, wrapped to 0.4, hand rotate 0.8 faded to 0.68', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'beat', { loop: true, speed: 2 });
  tick(tracks, 10, 3);
  playClip(tracks, 0, 'lift', { speed: 0, mixDuration: 1 });
  tick(tracks, 10, 1);
  assert.equal(near(channel(r, posed(tracks, 0.05), 'hand', 'rotate')), 0.68);
});
