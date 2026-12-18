import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import test from 'node:test';
import {
  decodeSave,
  encodeSave,
  type FrameContext,
} from '../../core/src/index.ts';
import {
  metronome,
  MetronomeProbe,
  metronomeSim,
  type MetronomeState,
  type ProbeCall,
} from '../src/index.ts';

const RUN = { seed: 7, level: 1 };

/** A fresh state of RUN moved to `tick`, with `hits` taken and beats decided up to `beat`. */
function at(tick: number, beat = 0, hits = 0): MetronomeState {
  return { ...metronomeSim.create(RUN, []), tick, beat, hits };
}

/** decodeSave of the metronome's save over `stored` ({key: text}). */
function decode(stored: Readonly<Record<string, string>>) {
  return decodeSave(metronome.save, (key) => stored[key] ?? null);
}

void test('the metronome catalog lists the coin clip in shell and the faces sheet in level, at the sizes of the files in public/ and their bytes per budget line', () => {
  const { entries, groups, sizes } = metronome.catalog;
  assert.deepEqual(groups, { shell: ['coin'], level: ['faces'] });
  assert.deepEqual(metronome.groups(), ['shell', 'level']);
  for (const entry of Object.values(entries))
    assert.equal(entry.bytes, statSync(`public${entry.url}`).size, entry.url);
  assert.deepEqual(sizes, {
    shell: { gpu: 0, imageCopies: 0, audio: 57_600, encodedAudio: 5477 },
    level: { gpu: 884_736, imageCopies: 70_510, audio: 0, encodedAudio: 0 },
  });
});

void test('the metronome save decodes fresh, current, a version 1 save with its best and no plays, the legacy digits and corrupt text', () => {
  assert.deepEqual(decode({}), {
    from: 'fresh',
    value: { best: 0, plays: 0 },
    why: 'empty',
    detail: '',
  });
  const key = metronome.save.key;
  assert.deepEqual(
    decode({ [key]: encodeSave(metronome.save, { best: 5, plays: 3 }) }),
    { from: 'current', value: { best: 5, plays: 3 } },
  );
  assert.deepEqual(decode({ [key]: '{"version":1,"data":{"best":4}}' }), {
    from: 'migrated',
    value: { best: 4, plays: 0 },
    version: 1,
  });
  assert.deepEqual(decode({ 'metronome-best': '6' }), {
    from: 'legacy',
    value: { best: 6, plays: 0 },
    key: 'metronome-best',
  });
  assert.deepEqual(
    decode({ [key]: '{"version":2,"data":{"best":-1,"plays":"x"}}' }),
    {
      from: 'current',
      value: { best: 0, plays: 0 },
    },
  );
});

void test('settle keeps the best hits and counts a play for a level ended or lost, not for a quit or a hidden page', () => {
  const saved = { best: 5, plays: 2 };
  const s = at(480, 8, 7);
  assert.deepEqual(metronome.settle(saved, s, 'level'), { best: 7, plays: 3 });
  assert.deepEqual(metronome.settle(saved, s, 'death'), { best: 7, plays: 3 });
  assert.deepEqual(metronome.settle(saved, s, 'quit'), { best: 7, plays: 2 });
  assert.deepEqual(metronome.settle(saved, at(100, 1, 1), 'hidden'), {
    best: 5,
    plays: 2,
  });
});

void test('the metronome flow goes title, play, result and back to play on again, quits to the title and ignores the rest', () => {
  const { flow } = metronome;
  assert.equal(flow.initial, 'title');
  assert.equal(flow.next('title', { type: 'start' }), 'play');
  assert.equal(flow.next('play', { type: 'end' }), 'result');
  assert.equal(flow.next('result', { type: 'again' }), 'play');
  assert.equal(flow.next('result', { type: 'quit' }), 'title');
  assert.equal(flow.next('play', { type: 'quit' }), 'title');
  assert.equal(flow.next('title', { type: 'end' }), 'title');
});

void test('the metronome ui keeps its previous snapshot while hits, misses and beats left stay, and makes a new one when a beat is decided', () => {
  const first = metronome.ui(at(10), null);
  assert.deepEqual(first, { hits: 0, misses: 0, left: 8 });
  assert.equal(metronome.ui(at(30), first), first);
  assert.deepEqual(metronome.ui(at(60, 1, 1), first), {
    hits: 1,
    misses: 0,
    left: 7,
  });
});

void test('a tap command is its lane while the level runs and nothing once it ended; calm holds with the beat over 30 ticks away; resume keeps the options until the end', () => {
  const ended = { ...at(480, 8), endedAt: 480 };
  assert.equal(metronome.command({ type: 'tap', lane: 'R' }, at(10)), 'R');
  assert.equal(metronome.command({ type: 'tap', lane: 'R' }, ended), null);
  assert.deepEqual(
    [29, 30, 31].map((tick) => metronome.calm(at(tick))),
    [true, false, false],
  );
  assert.equal(metronome.calm(ended), true);
  assert.deepEqual(metronome.resume(at(10)), RUN);
  assert.equal(metronome.resume(ended), null);
});

void test('the metronome cues play the coin on a hit and plan a quiet tick for each beat inside (fromS, toS]', () => {
  const { cues } = metronome;
  assert.equal(cues.on.hit?.sound, 'coin');
  assert.deepEqual(cues.named.tick, { sound: 'coin', bus: 'ui', gain: 0.3 });
  assert.deepEqual(cues.ahead?.(at(0), 0.5, 1.6), [
    { cue: 'tick', atS: 1, key: 'tick:1:1' },
    { cue: 'tick', atS: 1.5, key: 'tick:1:2' },
  ]);
});

void test('the metronome input maps F, J, the arrows and two pad buttons to the lanes, pauses on Escape and P, and splits a 1280 × 720 screen into two zones', () => {
  const { input } = metronome;
  assert.deepEqual(input.keys, {
    KeyF: 'L',
    KeyJ: 'R',
    ArrowLeft: 'L',
    ArrowRight: 'R',
  });
  assert.deepEqual(input.pause, ['Escape', 'KeyP']);
  assert.deepEqual(input.pad, { 0: 'L', 1: 'R' });
  const view = {
    width: 1280,
    height: 720,
    dpr: 2,
    safe: { top: 0, right: 0, bottom: 0, left: 0 },
  };
  assert.deepEqual(
    input.zones?.map((zone) => [zone.action, zone.rect(view)]),
    [
      ['L', [0, 0, 640, 720]],
      ['R', [640, 0, 640, 720]],
    ],
  );
});

/** A frame context at `tick` and `alpha`. */
function frameAt(tick: number, alpha: number): FrameContext {
  return { tick, hz: 120, alpha, simTime: tick / 120, renderTime: tick / 120 };
}

void test('MetronomeProbes sharing a journal record every hook in call order, and one made to fail throws on its third frame without recording it', () => {
  const journal: ProbeCall[] = [];
  const a = new MetronomeProbe('a', journal);
  const b = new MetronomeProbe('b', journal, 3);
  const s = at(60);
  a.tick(s, [{ type: 'beat', beat: 0, lane: 'L' }], { tick: 60, inFrame: 0 });
  b.reset(s);
  a.layout();
  b.frame(s, frameAt(60, 0.25));
  b.frame(s, frameAt(61, 0.5));
  assert.throws(
    () => b.frame(s, frameAt(62, 0)),
    /^Error: b failed on frame 3$/,
  );
  a.dispose();
  assert.deepEqual(journal, [
    { probe: 'a', hook: 'tick', tick: 60, inFrame: 0, events: ['beat'] },
    { probe: 'b', hook: 'reset', tick: 60 },
    { probe: 'a', hook: 'layout' },
    { probe: 'b', hook: 'frame', tick: 60, alpha: 0.25 },
    { probe: 'b', hook: 'frame', tick: 61, alpha: 0.5 },
    { probe: 'a', hook: 'dispose' },
  ]);
  assert.equal(b.frames, 3);
});
