import assert from 'node:assert/strict';
import test from 'node:test';
import { createGovernor, type Governor } from '../src/index.ts';

function present(
  governor: Governor,
  startMs: number,
  seconds: number,
  delivered: number,
  target: number | null,
  calm = true,
) {
  for (let i = 1; i <= seconds * delivered; i++)
    governor.frame(startMs + (i * 1000) / delivered, calm, target);
}

void test('a governor at full quality requires a fresh fast streak after a cadence change or a load', () => {
  const g = createGovernor();
  g.frame(0, true, 60);
  present(g, 0, 10, 60, 60);
  assert.equal(g.headroom, false);
  present(g, 10000, 4, 60, 60);
  assert.deepEqual([g.tier, g.pending, g.headroom], [0, 'none', true]);
  present(g, 14000, 2, 50, 60);
  assert.equal(g.headroom, false);
  present(g, 16000, 14, 60, 60);
  assert.equal(g.headroom, true);
  g.frame(30001, true, 90);
  assert.equal(g.headroom, false);
  present(g, 30001, 14, 90, 90);
  assert.equal(g.headroom, true);
  g.load(44001);
  assert.equal(g.headroom, false);
});

void test('a known cadence detects missed slots even when every interval looks like a slower display', () => {
  for (const [target, delivered] of [
    [60, 30],
    [120, 60],
    [90, 45],
  ] as const) {
    const g = createGovernor();
    g.frame(0, true, target);
    present(g, 0, 4.5, delivered, target);
    assert.deepEqual([g.hz, g.tier, g.pending], [target, 1, 'none']);
  }
});

void test('matching the requested cadence earns quality at 45 Hz, fractional rates and native refresh', () => {
  for (const hz of [45, 59.94, 60, 72, 90, 120, 144]) {
    const g = createGovernor(1);
    g.frame(0, true, hz);
    present(g, 0, 14, hz, hz);
    assert.deepEqual([g.hz, g.tier, g.pending], [hz, 0, 'none']);
  }
});

void test('a target change or long gap discards the pending downgrade and starts two fresh windows', () => {
  for (const target of [60, 120]) {
    const g = createGovernor();
    g.frame(0, false, 120);
    present(g, 0, 4.5, 60, 120, false);
    assert.equal(g.pending, 'down');
    const at = target === 120 ? 5100 : 4510;
    g.frame(at, true, target);
    assert.deepEqual([g.hz, g.pending, g.tier], [target, 'none', 0]);
    present(g, at, 3.5, target / 2, target);
    assert.equal(g.tier, 0);
    present(g, at + 3500, 1, target / 2, target);
    assert.equal(g.tier, 1);
  }
});

void test('a missing or invalid target starts fresh automatic observation without a stale proposal', () => {
  for (const hz of [null, 0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    const g = createGovernor();
    g.frame(0, false, 90);
    present(g, 0, 4.5, 45, 90, false);
    g.frame(4510, true, hz);
    assert.deepEqual([g.hz, g.pending, g.tier], [0, 'none', 0]);
    present(g, 4510, 5, 45, hz);
    assert.deepEqual([g.hz, g.pending, g.tier], [45, 'none', 0]);
  }
});

void test('resume during a load keeps the original quiet deadline and accepts a new target immediately', () => {
  const g = createGovernor();
  g.load(0);
  present(g, 0, 2, 30, 90);
  g.load(2000, 'resume');
  g.frame(2000, true, 60);
  assert.equal(g.hz, 60);
  present(g, 2000, 4.5, 30, 60);
  assert.equal(g.tier, 0);
  present(g, 6500, 1, 30, 60);
  assert.equal(g.tier, 1);
});

void test('changing cadence and resuming preserve the upgrade cooldown after a downgrade', () => {
  const g = createGovernor();
  g.frame(0, true, 60);
  present(g, 0, 4.5, 30, 60);
  assert.equal(g.tier, 1);
  g.load(4600, 'resume');
  g.frame(4600, true, 120);
  present(g, 4600, 18, 120, 120);
  assert.deepEqual([g.tier, g.pending], [1, 'up']);
  present(g, 22600, 2, 120, 120);
  assert.deepEqual([g.tier, g.pending], [0, 'none']);
});
