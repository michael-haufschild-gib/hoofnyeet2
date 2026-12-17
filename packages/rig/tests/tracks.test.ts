import assert from 'node:assert/strict';
import test from 'node:test';
import { advance, playClip, type RigEvent, type Track } from '../src/index.ts';
import { ARM, compiled, near } from './fixtures/arm.ts';

const r = compiled(ARM);

/** What a fresh track holds before it plays anything: no clip, no fade, at full weight. */
const EMPTY: Track = {
  additive: false,
  alpha: 1,
  clip: null,
  from: null,
  fromLoop: false,
  fromSpeed: 1,
  fromTime: 0,
  loop: false,
  mix: 0,
  mixDuration: 0,
  speed: 1,
  time: 0,
};

/** An event as `name@t` on track n, with the time playback reached when it was raised. */
interface Raised {
  readonly label: string;
  readonly at: number;
}

/** Advances `tracks` for `ticks` ticks at `hz`, collecting every event with the tick time it was raised at. */
function run(tracks: Track[], hz: number, ticks: number): Raised[] {
  const raised: Raised[] = [];
  const out: RigEvent[] = [];
  for (let tick = 1; tick <= ticks; tick += 1) {
    out.length = 0;
    advance(r, tracks, hz, out);
    for (const e of out)
      raised.push({
        label: `${e.track}:${e.clip}:${e.name}@${e.t}`,
        at: tick / hz,
      });
  }
  return raised;
}

/** The labels of `raised`, in order. */
const labels = (raised: readonly Raised[]) => raised.map((e) => e.label);

/** Seconds of clip time at which each event of a looping 'beat' falls, pass by pass, up to `until`. */
function beatMoments(until: number): number[] {
  const moments: number[] = [];
  for (let pass = 0; pass * 0.5 <= until; pass += 1)
    for (const t of [0, 0.25, 0.5])
      if (pass * 0.5 + t <= until) moments.push(pass * 0.5 + t);
  return moments;
}

void test('playClip on an empty list creates every track up to index 2 empty and returns track 2 playing beat from 0, looping, at speed 1', () => {
  const tracks: Track[] = [];
  const track = playClip(tracks, 2, 'beat', { loop: true });
  assert.deepEqual(
    [tracks.length, tracks[0], tracks[1], track, tracks[2] === track],
    [3, EMPTY, EMPTY, { ...EMPTY, clip: 'beat', loop: true }, true],
  );
});

void test('playClip with a mixDuration of 0.2 hands the playing lift, its time 0.3 and loop flag to from, and restarts at time 0 with the given speed', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'lift', { loop: true });
  advance(r, tracks, 10, []);
  advance(r, tracks, 10, []);
  advance(r, tracks, 10, []);
  const track = playClip(tracks, 0, 'drop', { mixDuration: 0.2, speed: 2 });
  assert.deepEqual(
    { ...track, fromTime: Math.round(track.fromTime * 1e9) / 1e9 },
    {
      ...EMPTY,
      clip: 'drop',
      speed: 2,
      from: 'lift',
      fromTime: 0.3,
      fromLoop: true,
      mixDuration: 0.2,
    },
  );
});

void test('playClip without a mixDuration drops the outgoing clip at once, so from is null and the new clip weighs fully', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'lift');
  playClip(tracks, 0, 'drop', { mixDuration: 0.4 });
  const track = playClip(tracks, 0, 'nod');
  assert.deepEqual(
    [track.clip, track.from, track.fromTime, track.mixDuration],
    ['nod', null, 0, 0],
  );
});

void test('playClip interrupting a fade keeps the outgoing clip when the fade is before halfway, and the incoming one when it is past halfway', () => {
  const early: Track[] = [];
  playClip(early, 0, 'lift');
  playClip(early, 0, 'drop', { mixDuration: 1 });
  advance(r, early, 4, []);
  playClip(early, 0, 'nod', { mixDuration: 0.5 });
  const late: Track[] = [];
  playClip(late, 0, 'lift');
  playClip(late, 0, 'drop', { mixDuration: 1 });
  advance(r, late, 4, []);
  advance(r, late, 4, []);
  advance(r, late, 4, []);
  playClip(late, 0, 'nod', { mixDuration: 0.5 });
  assert.deepEqual(
    [early[0]?.from, early[0]?.fromTime, late[0]?.from, late[0]?.fromTime],
    ['lift', 0.25, 'drop', 0.75],
  );
});

void test('playClip rejects track 32, track -1, track 1.5, a speed of -1 and a NaN mixDuration with RangeErrors that say what to pass', () => {
  const messages = [
    () => playClip([], 32, 'beat'),
    () => playClip([], -1, 'beat'),
    () => playClip([], 1.5, 'beat'),
    () => playClip([], 0, 'beat', { speed: -1 }),
    () => playClip([], 0, 'beat', { mixDuration: Number.NaN }),
  ].map((play) => {
    try {
      play();
      return 'no error';
    } catch (error) {
      return error instanceof RangeError ? error.message : String(error);
    }
  });
  assert.deepEqual(messages, [
    'Track index 32 is not a whole number from 0 to 31: number tracks from 0, lowest drawn first.',
    'Track index -1 is not a whole number from 0 to 31: number tracks from 0, lowest drawn first.',
    'Track index 1.5 is not a whole number from 0 to 31: number tracks from 0, lowest drawn first.',
    'speed is -1: play at 0 (held) or faster.',
    'mixDuration is NaN: fade over 0 s (at once) or more.',
  ]);
});

for (const hz of [30, 60, 144]) {
  void test(`advance at ${hz} Hz raises each event of a looping half-second beat exactly once per pass over 13/6 s, within one tick of its time`, () => {
    const tracks: Track[] = [];
    playClip(tracks, 0, 'beat', { loop: true });
    const raised = run(tracks, hz, (13 * hz) / 6);
    const moments = beatMoments(13 / 6);
    const late = raised.filter(
      (e, i) =>
        !(
          e.at >= (moments[i] ?? 0) - 1e-9 &&
          e.at <= (moments[i] ?? 0) + 1 / hz + 1e-9
        ),
    );
    assert.deepEqual(
      { labels: labels(raised), late },
      {
        labels: [
          '0:beat:down@0',
          '0:beat:up@0.25',
          '0:beat:end@0.5',
          '0:beat:down@0',
          '0:beat:up@0.25',
          '0:beat:end@0.5',
          '0:beat:down@0',
          '0:beat:up@0.25',
          '0:beat:end@0.5',
          '0:beat:down@0',
          '0:beat:up@0.25',
          '0:beat:end@0.5',
          '0:beat:down@0',
        ],
        late: [],
      },
    );
  });

  void test(`advance at ${hz} Hz raises a one-shot clip's events at 0.1 s and at its 0.4 s end once each over 1 s, and nothing after it ends`, () => {
    const tracks: Track[] = [];
    playClip(tracks, 0, 'once');
    const raised = run(tracks, hz, hz);
    assert.deepEqual(labels(raised), ['0:once:a@0.1', '0:once:b@0.4']);
  });
}

void test('advance at 144 Hz with speed 1.5 raises over 100 ticks the seven beat events speed 1 raises over 150 ticks', () => {
  const fast: Track[] = [];
  playClip(fast, 0, 'beat', { loop: true, speed: 1.5 });
  const slow: Track[] = [];
  playClip(slow, 0, 'beat', { loop: true });
  const raised = labels(run(fast, 144, 100));
  assert.deepEqual([raised.length, raised], [7, labels(run(slow, 144, 150))]);
});

void test('advance raises an event at 0 on the first tick that leaves 0, never while the track is held at speed 0, and again after playClip restarts', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'beat', { speed: 0 });
  const held = run(tracks, 60, 10);
  const track = tracks[0] ?? EMPTY;
  track.speed = 1;
  const moving = run(tracks, 60, 3);
  playClip(tracks, 0, 'beat');
  const restarted = run(tracks, 60, 1);
  assert.deepEqual(
    [labels(held), labels(moving), labels(restarted)],
    [[], ['0:beat:down@0'], ['0:beat:down@0']],
  );
});

void test('advance raises no events from a clip fading out, only from the one fading in, and drops from once the 0.25 s fade completes', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'beat', { loop: true });
  run(tracks, 60, 6);
  playClip(tracks, 0, 'once', { mixDuration: 0.25 });
  const raised = run(tracks, 60, 30);
  const track = tracks[0] ?? EMPTY;
  assert.deepEqual(
    [labels(raised), track.from, track.mix, track.fromTime],
    [['0:once:a@0.1', '0:once:b@0.4'], null, 0.25, 0],
  );
});

void test('advance lists events track by track within a tick: track 0 beat before track 1 beat when both pass their start', () => {
  const tracks: Track[] = [];
  playClip(tracks, 1, 'beat');
  playClip(tracks, 0, 'beat');
  assert.deepEqual(labels(run(tracks, 60, 1)), [
    '0:beat:down@0',
    '1:beat:down@0',
  ]);
});

void test('advance keeps counting clip time past the end, 0.75 s into a looping 0.5 s beat and a 0.4 s one-shot after 45 ticks at 60 Hz', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'beat', { loop: true });
  playClip(tracks, 1, 'once');
  run(tracks, 60, 45);
  assert.deepEqual(
    tracks.map((track) => Math.round(track.time * 1e9) / 1e9),
    [0.75, 0.75],
  );
});

void test('advance throws a RangeError for a rate of 0, a negative speed or fromSpeed and a clip name the rig lacks, suggesting the nearest clip', () => {
  const messages = [
    () => advance(r, [], 0, []),
    () => advance(r, [{ ...EMPTY, clip: 'beat', speed: -2 }], 60, []),
    () =>
      advance(
        r,
        [
          {
            ...EMPTY,
            clip: 'beat',
            from: 'lift',
            fromSpeed: -1,
            mixDuration: 1,
          },
        ],
        60,
        [],
      ),
    () => advance(r, [{ ...EMPTY, clip: 'beet' }], 60, []),
  ].map((step) => {
    try {
      step();
      return 'no error';
    } catch (error) {
      return error instanceof RangeError ? error.message : String(error);
    }
  });
  assert.deepEqual(messages, [
    "hz is 0: advance by the sim's fixed rate, ticks per second above 0.",
    'tracks[0].speed is -2: play at 0 (held) or faster.',
    'tracks[0].fromSpeed is -1: play at 0 (held) or faster.',
    "A track plays clip 'beet', which rig 'arm' does not have: did you mean 'beat'?",
  ]);
});

void test('a clip fading out plays on at its own speed: beat at speed 2 under lift at speed 0 moves 0.2 s a tick at 10 Hz while lift holds at 0', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'beat', { loop: true, speed: 2 });
  advance(r, tracks, 10, []);
  advance(r, tracks, 10, []);
  advance(r, tracks, 10, []);
  playClip(tracks, 0, 'lift', { speed: 0, mixDuration: 1 });
  advance(r, tracks, 10, []);
  const track = tracks[0];
  assert.deepEqual(
    [
      track?.time,
      near(track?.fromTime ?? Number.NaN),
      track?.fromSpeed,
      track?.speed,
    ],
    [0, 0.8, 2, 0],
  );
});

void test('a fade that completes drops its outgoing clip with its time, speed and loop flag back to the empty track values', () => {
  const tracks: Track[] = [];
  playClip(tracks, 0, 'beat', { loop: true, speed: 2 });
  playClip(tracks, 0, 'lift', { mixDuration: 0.2 });
  advance(r, tracks, 10, []);
  advance(r, tracks, 10, []);
  const track = tracks[0];
  assert.deepEqual(
    [track?.from, track?.fromTime, track?.fromSpeed, track?.fromLoop],
    [null, 0, 1, false],
  );
});
