import assert from 'node:assert/strict';
import test from 'node:test';
import { effortPilot, effortStyles } from '../../scripts/effort/hands.mjs';
import { EffortMeasure } from '../../scripts/effort/measure.mjs';
import { matchedEffort } from '../../scripts/effort/report.mjs';

void test('two touching thumbs have no rest until both lift and a one-second truce adds no finger rest', () => {
  const receipt = new EffortMeasure(effortStyles.two);
  function edge(tick, pad, hand, down, pair = false) {
    receipt.edge({ tick, ms: (tick * 1000) / 120, hand, pad, down }, pair);
  }
  for (let t = 1; t <= 720; t++) {
    receipt.begin(t <= 240 || t > 360, t);
    if (t === 12) {
      edge(t, 'L', 0, true);
      edge(t, 'R', 1, true, true);
    }
    if (t === 18) edge(t, 'L', 0, false);
    if (t === 24) edge(t, 'R', 1, false);
    if (t === 132) edge(t, 'S', 1, true);
    if (t === 144) edge(t, 'S', 1, false);
    if (t === 480) edge(t, 'P', 0, true);
    if (t === 492) edge(t, 'P', 0, false);
  }
  assert.deepEqual(receipt.finish(720), {
    ticks: 600,
    L: 1,
    P: 1,
    S: 1,
    R: 1,
    pairs: 1,
    peak: [1, 1, 2],
    five: [2, 2, 4],
    freeMs: 4700,
    restMs: 2900,
    longestMs: 1900,
    rests: 2,
  });
});

function play(style) {
  const downs = [];
  const actions = [];
  const pilot = effortPilot(
    style,
    { participant: 72, level: 34, known: 4, attempt: 1 },
    (edge, partner) => {
      if (edge.down) downs.push({ ...edge, partner });
    },
  );
  const phase = Object.freeze({ phase: 'wave' });
  for (let tick = 1; tick <= 1200; tick++)
    actions.push(...pilot.sample(phase, tick));
  return { downs, actions };
}

void test('blind pairs and fast alternation need only a GO and enforce the two thumb travel limits through SPECIAL', () => {
  for (const style of [effortStyles.pair600, effortStyles.alt12]) {
    const { downs, actions } = play(style);
    assert.deepEqual(play(style).downs, downs);
    assert.ok(actions.includes('sDown'));
    const paired = actions.filter((a) => a.held).length;
    if (style.period) assert.ok(paired >= 8);
    else assert.equal(paired, 0);
    const latest = [];
    for (const edge of downs) {
      const prior = latest[edge.hand];
      if (prior)
        assert.ok(
          edge.ms - prior.ms >= (edge.pad === prior.pad ? 166 : 240) - 1e-6,
        );
      latest[edge.hand] = edge;
    }
  }
});

void test('the duration comparison excludes an early death and a later retry win on that same door', () => {
  const first = {
    exit: 'clear',
    steps: 1200,
    L: 10,
    R: 10,
    P: 0,
    S: 0,
    ticks: 1000,
    wave: 720,
    restMs: 1000,
    pulledMs: 200,
  };
  const learned = {
    ...first,
    steps: 1080,
    L: 5,
    R: 5,
    P: 2,
    S: 3,
    ticks: 880,
    wave: 480,
    restMs: 3000,
    pulledMs: 600,
  };
  const failed = { ...learned, exit: 'dead', steps: 480 };
  const panel = [
    { visits: { base: [first], trained: [learned] } },
    { visits: { base: [first], trained: [failed, learned] } },
  ];
  assert.deepEqual(matchedEffort(panel, 'base', 'trained'), {
    count: 1,
    savedDowns: 5,
    savedSeconds: 1,
    savedWave: 2,
    savedBoss: -1,
    addedRest: 2,
    addedPull: 0.4,
  });
});
